// src/AuthContext/AuthContext.js
import React, { createContext, useContext, useEffect, useState } from "react";
import { auth, db } from "../firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile
} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import obraService from "../services/obraService";

const AuthContext = createContext();

function makeError(code, message) {
  const err = new Error(message || "Erro de autenticação");
  err.code = code;
  return err;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        let u = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || "",
          provider: fbUser.providerData?.[0]?.providerId || "password",
        };

        try {
          const userDocRef = doc(db, "users", fbUser.uid);
          const snap = await getDoc(userDocRef);
          if (snap.exists()) {
            const data = snap.data();
            // Garantir que funcao seja sempre uma string normalizada
            const funcao = (data.funcao || "")
              .toString()
              .normalize("NFD")
              .replace(/\p{Diacritic}/gu, "")
              .trim()
              .toLowerCase();
            u = { 
              ...u, 
              ...data,
              funcao: funcao || "engenheiro" // default para engenheiro se não tiver
            };
          } else {
            // Se o documento não existir, tentar novamente após um delay (pode ser um problema de timing)
            console.warn("Documento do usuário não encontrado no Firestore na primeira tentativa, tentando novamente...");
            await new Promise(resolve => setTimeout(resolve, 500));
            const snapRetry = await getDoc(userDocRef);
            if (snapRetry.exists()) {
              const dataRetry = snapRetry.data();
              const funcaoRetry = (dataRetry.funcao || "")
                .toString()
                .normalize("NFD")
                .replace(/\p{Diacritic}/gu, "")
                .trim()
                .toLowerCase();
              u = { 
                ...u, 
                ...dataRetry,
                funcao: funcaoRetry || "engenheiro"
              };
              console.log("Documento encontrado na segunda tentativa, função:", u.funcao);
            } else {
              console.error("Documento do usuário não encontrado no Firestore após retry");
              u.funcao = "engenheiro"; // fallback
            }
          }
        } catch (err) {
          console.warn("Erro ao buscar user doc:", err);
          // Em caso de erro, usar padrão
          u.funcao = "engenheiro";
        }

        try { localStorage.setItem("currentUser", JSON.stringify(u)); } catch(e){/*ignore*/}
        setUser(u);
      } else {
        localStorage.removeItem("currentUser");
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsub();
  }, []);

  async function signUp({ nome, sobrenome, email, telefone, senha, funcao }) {
    if (!email || !senha) throw makeError("auth/invalid-input", "Email e senha são obrigatórios.");
    
    // Normalizar função antes de salvar
    const funcaoNormalizada = (funcao || "engenheiro")
      .toString()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim()
      .toLowerCase();
    
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, senha);
      const displayName = `${(nome || "").trim()} ${(sobrenome || "").trim()}`.trim();
      if (displayName) {
        try { await updateProfile(cred.user, { displayName }); } catch(e){ console.warn(e); }
      }
      
      // Garantir que o documento seja salvo antes de continuar
      try {
        const userDocRef = doc(db, "users", cred.user.uid);
        const userData = {
          uid: cred.user.uid,
          nome: (nome || "").trim(),
          sobrenome: (sobrenome || "").trim(),
          telefone: (telefone || "").trim(),
          displayName: displayName,
          email: email.toLowerCase(),
          funcao: funcaoNormalizada,
          criadoEm: serverTimestamp()
        };
        await setDoc(userDocRef, userData);
        console.log("Usuário criado no Firestore com função:", funcaoNormalizada);
        
        // Aguardar um pouco para garantir que o documento foi escrito
        await new Promise(resolve => setTimeout(resolve, 300));
        
        // Ler o documento de volta para garantir que foi salvo
        const snap = await getDoc(userDocRef);
        if (snap.exists()) {
          const data = snap.data();
          console.log("Documento confirmado no Firestore:", data.funcao);
        } else {
          console.warn("Documento não encontrado após criação, tentando novamente...");
          // Tentar mais uma vez
          await setDoc(userDocRef, userData);
        }
        
        // Se o usuário é proprietário, vincular obras pendentes
        if (funcaoNormalizada === "proprietario") {
          try {
            const emailLower = email.toLowerCase();
            const obrasVinculadas = await obraService.vincularObrasAoProprietario(
              emailLower,
              cred.user.uid
            );
            if (obrasVinculadas > 0) {
              console.log(`Vinculadas ${obrasVinculadas} obra(s) ao novo proprietário`);
            }
          } catch (e) {
            console.warn("Erro ao vincular obras ao proprietário (não crítico):", e);
            // Não bloquear o cadastro se isso falhar
          }
        }
      } catch (e) {
        console.error("Falha ao gravar user doc em Firestore:", e);
        // Se falhar ao salvar no Firestore, ainda temos o usuário no Auth
        // Isso é um problema, mas não vamos bloquear o cadastro
        throw makeError("firestore/error", "Erro ao salvar dados do usuário no banco de dados. Por favor, tente fazer login.");
      }
      
      return { uid: cred.user.uid, email: cred.user.email, displayName: displayName || "", funcao: funcaoNormalizada };
    } catch (err) {
      // Tratar erro de email já em uso de forma mais amigável
      if (err.code === "auth/email-already-in-use") {
        throw makeError(
          "auth/email-already-in-use", 
          "Este email já está cadastrado. Por favor, faça login ao invés de criar uma nova conta. Se você esqueceu sua senha, use a opção de recuperação de senha."
        );
      }
      // Tratar outros erros
      const errorMessage = err.code === "auth/weak-password" 
        ? "A senha é muito fraca. Use pelo menos 6 caracteres."
        : err.code === "auth/invalid-email"
        ? "O email fornecido não é válido."
        : err.message || "Erro ao criar conta. Tente novamente.";
      
      throw makeError(err.code || "auth/error", errorMessage);
    }
  }

  // signIn: usa Firebase Auth (onAuthStateChanged fará setUser)
  async function signIn({ email, senha }) {
    if (!email || !senha) throw makeError("auth/invalid-input", "Email e senha são obrigatórios.");
    try {
      const cred = await signInWithEmailAndPassword(auth, email, senha);
      return { uid: cred.user.uid, email: cred.user.email, displayName: cred.user.displayName || "" };
    } catch (err) {
      // rethrow com código original (para o front mapear)
      throw makeError(err.code || "auth/error", err.message || String(err));
    }
  }

  async function signOut() {
    try {
      await firebaseSignOut(auth);
      return true;
    } catch (err) {
      throw makeError(err.code || "auth/error", err.message || String(err));
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, signUp, signIn, signOut, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
