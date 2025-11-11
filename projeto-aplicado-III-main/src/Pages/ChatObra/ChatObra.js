import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../AuthContext/AuthContext';
import obraService from '../../services/obraService';
import './ChatObra.css';

export default function ChatObra() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mensagens, setMensagens] = useState([]);
  const [novaMensagem, setNovaMensagem] = useState('');
  const [obraNome, setObraNome] = useState('');
  const [temPermissao, setTemPermissao] = useState(false);

  // Carregar nome da obra e verificar permissões
  useEffect(() => {
    async function loadObra() {
      if (!user) {
        navigate('/login');
        return;
      }

      try {
        // Try to load from Firebase first
        let obra = null;
        try {
          obra = await obraService.getObraById(id);
        } catch (e) {
          console.warn('Erro ao carregar obra do Firebase:', e);
        }

        // Fallback to localStorage
        if (!obra) {
          const obras = JSON.parse(localStorage.getItem('obras') || '[]');
          obra = obras.find(o => String(o.id) === String(id));
        }

        if (!obra) {
          alert('Obra não encontrada.');
          navigate('/obras');
          return;
        }

        setObraNome(obra.nome || 'Obra');

        // Verificar se usuário tem permissão (é proprietário OU engenheiro da obra)
        const isEngenheiro = String(user?.uid) === String(obra?.engenheiroId);
        const isProprietario = String(user?.uid) === String(obra?.proprietarioId) ||
          ((obra?.proprietarioEmail || '').toLowerCase() === (user?.email || '').toLowerCase());

        if (!isEngenheiro && !isProprietario) {
          alert('Você não tem permissão para acessar o chat desta obra.');
          navigate('/obras');
          return;
        }

        setTemPermissao(true);
      } catch (err) {
        console.error('Erro ao carregar obra:', err);
        navigate('/obras');
      }
    }

    loadObra();
  }, [id, user, navigate]);

  // Carregar mensagens do chat
  useEffect(() => {
    try {
      const msgs = JSON.parse(localStorage.getItem(`chat-mensagens-${id}`) || '[]');
      setMensagens(Array.isArray(msgs) ? msgs : []);
    } catch { setMensagens([]); }
  }, [id]);

  function handleEnviarMsg(e) {
    e.preventDefault();
    if (!novaMensagem.trim()) return;
    const msg = {
      autorId: user?.uid,
      autorNome: user?.nome || user?.email || 'Você',
      texto: novaMensagem.trim(),
      ts: Date.now(),
    };
    const novas = [...mensagens, msg];
    setMensagens(novas);
    localStorage.setItem(`chat-mensagens-${id}`, JSON.stringify(novas));
    setNovaMensagem('');
  }

  if (!temPermissao) {
    return null; // ou um spinner de carregamento
  }

  return (
    <div className="chat-obra-page">
      <div className="chat-obra-header">
        <div>
          <h2>Chat da Obra: {obraNome}</h2>
          <p className="chat-obra-explain">
            Converse diretamente com o engenheiro ou proprietário desta obra
          </p>
        </div>
        <Link to={`/detalhesObra/${id}`} className="link-voltar-chat">
          ← Voltar para detalhes
        </Link>
      </div>

      <div className="chat-mensagens">
        {mensagens.length === 0 && (
          <p className="mensagem-vazia">Nenhuma mensagem ainda. Inicie a conversa!</p>
        )}
        {mensagens.map((msg, idx) => (
          <div
            key={idx}
            className={msg.autorId === user?.uid ? 'mensagem-own' : 'mensagem-other'}
          >
            <strong>{msg.autorId === user?.uid ? 'Você' : msg.autorNome}</strong>:
            <span> {msg.texto}</span>
          </div>
        ))}
      </div>

      <form onSubmit={handleEnviarMsg} className="chat-form">
        <input
          type="text"
          placeholder="Digite sua mensagem..."
          value={novaMensagem}
          onChange={(e) => setNovaMensagem(e.target.value)}
          maxLength={600}
          required
        />
        <button type="submit">Enviar</button>
      </form>
    </div>
  );
}

