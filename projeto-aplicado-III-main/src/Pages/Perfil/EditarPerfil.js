import React, { useState, useEffect } from 'react';
import InputForm from '../../components/Formulario/InputForm';
import { useNavigate } from 'react-router-dom';
import Botao from '../../components/Botao/Botao';
import './EditarPerfil.css';
import { useAuth } from '../../AuthContext/AuthContext';
import userService from '../../services/userService';

const SESSION_KEYS = ['usuarioLogado', 'currentUser', 'auth_user'];
const COMMON_USER_ARRAY_KEYS = ['usuarios', 'users', 'Users', 'Usuarios'];

function safeParse(json, fallback) {
  try { return JSON.parse(json); } catch { return fallback; }
}

function maskPhone(v = '') {
  const only = v.replace(/\D/g, '').slice(0, 11);
  if (only.length <= 10) {
    return only.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  }
  return only.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

function findUserArrayKeys() {
  const keys = new Set(COMMON_USER_ARRAY_KEYS);
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    const parsed = safeParse(localStorage.getItem(k), null);
    if (Array.isArray(parsed) && parsed.some(u => u && typeof u === 'object' && ('email' in u || 'nome' in u))) {
      keys.add(k);
    }
  }
  return Array.from(keys);
}

/** Procura e retorna o primeiro usuário existente nas coleções que combine por id OU por email (case-insensitive). */
function findExistingUser(oldId, oldEmailLower) {
  const keys = findUserArrayKeys();
  for (const key of keys) {
    const arr = safeParse(localStorage.getItem(key), []);
    if (!Array.isArray(arr)) continue;
    const hit = arr.find(u => {
      if (!u) return false;
      const byId = oldId && u.id === oldId;
      const byEmail = oldEmailLower && String(u.email || '').toLowerCase() === oldEmailLower;
      return byId || byEmail;
    });
    if (hit) return hit;
  }
  return null;
}

/** Atualiza o usuário em todas as coleções preservando senha e campos desconhecidos. */
function upsertUserEverywhere(oldUser, newFields) {
  const oldId = oldUser?.id ?? null;
  const oldEmailLower = String(oldUser?.email || '').toLowerCase();

  const persisted = findExistingUser(oldId, oldEmailLower);
  const mergedUser = { ...(persisted || {}), ...(oldUser || {}), ...newFields };

  // Atualiza arrays de usuários
  const arrayKeys = findUserArrayKeys();
  arrayKeys.forEach((key) => {
    let arr = safeParse(localStorage.getItem(key), []);
    if (!Array.isArray(arr)) arr = [];

    const newEmailLower = String(mergedUser.email || '').toLowerCase();

    // remove duplicatas por id/email
    arr = arr.filter((u) => {
      if (!u) return false;
      const sameOldEmail = String(u.email || '').toLowerCase() === oldEmailLower;
      const sameId = oldId && u.id === oldId;
      const sameNewId = mergedUser.id && u.id === mergedUser.id;
      const sameNewEmail = String(u.email || '').toLowerCase() === newEmailLower;
      return !(sameOldEmail || sameId || sameNewId || sameNewEmail);
    });

    arr.push({ ...mergedUser });
    localStorage.setItem(key, JSON.stringify(arr));
  });

  // Atualiza chaves de sessão
  const mergedJson = JSON.stringify(mergedUser);
  SESSION_KEYS.forEach((k) => localStorage.setItem(k, mergedJson));

  // Corrige chaves simples que possam ter guardado diretamente o email antigo
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    const v = localStorage.getItem(k);
    if (!v) continue;
    if (v === (oldEmailLower || '')) localStorage.setItem(k, mergedUser.email);
    const parsed = safeParse(v, null);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'email' in parsed && !('nome' in parsed)) {
      if (String(parsed.email || '').toLowerCase() === oldEmailLower) {
        parsed.email = mergedUser.email;
        localStorage.setItem(k, JSON.stringify(parsed));
      }
    }
  }

  return mergedUser;
}

export default function EditarPerfil() {
  const navigate = useNavigate();
  // Hook SEM condicional
  const auth = useAuth() || {};
  const { user, setUser, updateUser } = auth;

  const [id, setId] = useState(null);
  const [nome, setNome] = useState('');
  const [sobrenome, setSobrenome] = useState('');
  const [cargo, setCargo] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');

  // carrega usuário logado
  useEffect(() => {
    const u =
      SESSION_KEYS.map(k => safeParse(localStorage.getItem(k), null)).find(Boolean) ||
      user || null;

    if (u) {
      let n = u.nome ?? '';
      let s = u.sobrenome ?? '';
      if (!s && typeof n === 'string' && n.includes(' ')) {
        const partes = n.trim().split(/\s+/);
        n = partes.shift();
        s = partes.join(' ');
      }
      setId(u.id ?? null);
      setNome(n || '');
      setSobrenome(s || '');
      setCargo(u.cargo || u.funcao || '');
      setEmail(u.email || '');
      setTelefone(u.telefone || '');
    }
  }, [user]);

  function validar() {
    if (!nome.trim()) return 'Informe o nome.';
    if (!sobrenome.trim()) return 'Informe o sobrenome.';
    if (!cargo.trim()) return 'Informe o cargo.';
    if (!email.trim()) return 'Informe o email.';
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!re.test(email.trim())) return 'Email inválido.';
    if (telefone.trim()) {
      const only = telefone.replace(/\D/g, '');
      if (only.length < 10) return 'Telefone incompleto.';
    }
    return '';
  }

  async function salvarAlteracoes(e) {
    e?.preventDefault?.();

    const erro = validar();
    if (erro) return alert(erro);

    const oldUser =
      SESSION_KEYS.map(k => safeParse(localStorage.getItem(k), null)).find(Boolean) ||
      user || null;

    const efetiveId = (id ?? oldUser?.id) ?? `u_${Date.now()}`;

    const newFields = {
      id: efetiveId,
      nome: nome.trim(),
      sobrenome: sobrenome.trim(),
      cargo: cargo.trim(),
      funcao: cargo.trim(), // compat
      email: email.trim(),
      telefone: telefone.trim(),
    };

    // Update in Firebase if user exists there
    try {
      if (oldUser?.id) {
        await userService.updateUser(oldUser.id, newFields);
      } else {
        // Create new user in Firebase
        const createdUser = await userService.createUser(newFields);
        newFields.id = createdUser.id;
      }
    } catch (firebaseError) {
      console.warn('Erro ao salvar no Firebase, salvando apenas localmente:', firebaseError);
    }

    const finalUser = upsertUserEverywhere(oldUser, newFields);

    if (typeof setUser === 'function') setUser(finalUser);
    if (typeof updateUser === 'function') updateUser(finalUser);

    setTimeout(() => {
      try { navigate('/detalhesperfil', { replace: true }); }
      catch { window.location.assign('/detalhesperfil'); }
    }, 0);
  }

  function cancelarEdicao() {
    try { navigate('/detalhesperfil', { replace: true }); }
    catch { window.location.assign('/detalhesperfil'); }
  }

  return (
    <div className="container-editar-perfil">
      <h2>Editar Perfil</h2>

      <InputForm
        label="Nome"
        value={String(nome)}
        onChange={(e) => setNome(e.target.value)}
      />

      <InputForm
        label="Sobrenome"
        value={String(sobrenome)}
        onChange={(e) => setSobrenome(e.target.value)}
      />

      <InputForm
        label="Cargo"
        placeholder="Engenheiro, Proprietário, etc."
        value={String(cargo)}
        onChange={(e) => setCargo(e.target.value)}
      />

      <InputForm
        label="Email"
        type="email"
        value={String(email)}
        onChange={(e) => setEmail(e.target.value)}
      />

      <InputForm
        label="Telefone"
        placeholder="(48) 99999-9999"
        value={String(telefone)}
        onChange={(e) => setTelefone(maskPhone(e.target.value))}
      />

      <div className="botoes-editar-perfil">
        <Botao onClick={cancelarEdicao}>Cancelar</Botao>
        <Botao onClick={salvarAlteracoes}>Salvar</Botao>
      </div>
    </div>
  );
} // ⬅⬅⬅ ESSA CHAVE FINAL FECHA O COMPONENTE
