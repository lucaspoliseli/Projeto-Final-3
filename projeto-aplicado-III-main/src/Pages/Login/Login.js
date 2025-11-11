// src/Pages/Login/Login.jsx
import React, { useState } from 'react';
import { Link, useNavigate } from "react-router-dom";
import './Login.css';
import Botao from '../../components/Botao/Botao';
import Titulo from '../../components/Titulo/Titulo';
import InputForm from '../../components/Formulario/InputForm';
import { useAuth } from '../../AuthContext/AuthContext';

function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const navigate = useNavigate();
  const { signIn } = useAuth();

  // migra usuários da chave antiga "usuarios" -> "users", se necessário
  function migrateLegacyUsersIfNeeded() {
    try {
      const users = JSON.parse(localStorage.getItem('users') || '[]');
      if (Array.isArray(users) && users.length) return;

      const legacy = JSON.parse(localStorage.getItem('usuarios') || '[]');
      if (!Array.isArray(legacy) || !legacy.length) return;

      const migrated = legacy.map(u => ({
        id: u.id || (crypto?.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())),
        nome: `${u.nome || ''} ${u.sobrenome || ''}`.replace(/\s+/g, ' ').trim() || u.nome || '',
        email: u.email || '',
        senha: u.senha || '',
        funcao: (u.funcao || u.papel || u.role || '').toString().toLowerCase() || 'proprietario'
      }));
      localStorage.setItem('users', JSON.stringify(migrated));
    } catch (e) {
      console.error('Falha migrando usuários legacy:', e);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    try {
      // limpar chaves antigas que possam conflitar
      localStorage.removeItem('auth_user');
      localStorage.removeItem('usuarioLogado');

      // migração (se precisar)
      migrateLegacyUsersIfNeeded();

      // login via contexto (lê da chave "users" e salva "currentUser")
      await signIn({ email, senha });

      // Aguardar um pouco para o onAuthStateChanged atualizar o estado do usuário
      await new Promise(resolve => setTimeout(resolve, 500));

      // redirect (reconciliação já é feita pelo AuthContext no signIn)
      navigate('/obras', { replace: true });
    } catch (err) {
      console.error('Erro no login:', err);
      alert(err.message || 'Email ou senha inválidos!');
    }
  }

  return (
    <div className="login-page">
      <div className="login-container">
        <Titulo>Faça seu login!</Titulo>

        <form className="login-form" onSubmit={handleSubmit}>
          <InputForm
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <InputForm
            label="Senha"
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          {/* Se o seu <Botao> espera prop "tipo", mantenha; se for nativo, use type="submit" */}
          <Botao tipo="submit" className="login-button">Entrar</Botao>
        </form>

        <p>
          Não tem uma conta? <Link to="/cadastro">Registre-se</Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
