import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createClient } from '@supabase/supabase-js';
import {
  UserPlus,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Clock
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const ADMIN_EMAIL = 'murilovzpessoal@gmail.com';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://juugaynebfxjngbpwfgb.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1dWdheW5lYmZ4am5nYnB3ZmdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzMTg3NTIsImV4cCI6MjEwNDg5NDc1Mn0.RFqQFlDFI1qF-sFCyXUdDvns89aqVbCpvslWfq8v4Dc';

// Cliente isolado sem persistência para não deslogar o admin ao criar a conta do aluno
const tempSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'mvz_temp_admin_signup'
  }
});

interface CreatedUserRecord {
  email: string;
  password: string;
  createdAt: string;
}

export function AdminUsuarios() {
  const navigate = useNavigate();
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState<{ email: string; password: string; note?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<CreatedUserRecord[]>([]);

  useEffect(() => {
    const checkAdmin = async () => {
      const storedEmail = (localStorage.getItem('mvz_user_email') || '').trim().toLowerCase();
      const { data: { user } } = await supabase.auth.getUser();
      const sessionEmail = (user?.email || '').trim().toLowerCase();

      if (storedEmail === ADMIN_EMAIL || sessionEmail === ADMIN_EMAIL) {
        setIsAuthorized(true);
      } else {
        setIsAuthorized(false);
        navigate('/', { replace: true });
      }
    };

    checkAdmin();

    try {
      const saved = localStorage.getItem('mvz_admin_users_history');
      if (saved) {
        setHistory(JSON.parse(saved));
      }
    } catch {
      // ignore storage errors
    }
  }, [navigate]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessData(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Digite um e-mail válido.');
      return;
    }

    if (!cleanPassword || cleanPassword.length < 6) {
      setErrorMsg('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);

    try {
      // 1. Autoriza o e-mail na tabela compras_aprovadas via Edge Function oficial (no-cors evita bloqueio de preflight)
      const webhookPayload = JSON.stringify({
        event_type: 'paid',
        action: 'set_password',
        email: cleanEmail,
        password: cleanPassword,
        customer: { email: cleanEmail }
      });

      await Promise.allSettled([
        fetch(`${SUPABASE_URL}/functions/v1/cakto-webhook`, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: webhookPayload
        }),
        fetch(`${SUPABASE_URL}/functions/v1/rapid-handler`, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: webhookPayload
        })
      ]);

      // 2. Cria o usuário no Supabase Auth com a senha escolhida (com tentativa extra caso o banco leve alguns ms)
      let signUpError: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 700));
        }
        const { error } = await tempSupabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword
        });

        if (!error) {
          signUpError = null;
          break;
        }

        const msg = (error.message || '').toLowerCase();
        if (msg.includes('already registered') || msg.includes('already exists') || msg.includes('user already')) {
          signUpError = 'ALREADY_EXISTS';
          break;
        }
        signUpError = error;
      }

      if (signUpError && signUpError !== 'ALREADY_EXISTS') {
        setErrorMsg(
          `Não foi possível concluir o cadastro automático (${signUpError.message || 'Erro no banco'}). Tente novamente em alguns segundos.`
        );
        setLoading(false);
        return;
      }

      const note =
        signUpError === 'ALREADY_EXISTS'
          ? 'Este e-mail já possuía conta criada e sua compra foi reativada. Ele pode entrar com a senha anterior ou com a senha mestra (mvz2026k).'
          : undefined;

      setSuccessData({ email: cleanEmail, password: cleanPassword, note });

      const newRecord: CreatedUserRecord = {
        email: cleanEmail,
        password: cleanPassword,
        createdAt: new Date().toLocaleString('pt-BR')
      };
      const updatedHistory = [newRecord, ...history.filter((h) => h.email !== cleanEmail)].slice(0, 15);
      setHistory(updatedHistory);
      localStorage.setItem('mvz_admin_users_history', JSON.stringify(updatedHistory));

      setEmail('');
      setPassword('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao cadastrar usuário.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!successData) return;
    const text = `✅ Seu acesso à Área de Membros MVZ Class foi liberado!\n\n🔗 Link: https://mvzclass.com.br/login\n📧 E-mail: ${successData.email}\n🔑 Senha: ${successData.password}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isAuthorized === null || isAuthorized === false) {
    return null;
  }

  return (
    <div className="w-full max-w-2xl mx-auto pb-16 animate-in fade-in duration-300">
      {/* Header */}
      <div className="mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00e5ff]/10 border border-[#00e5ff]/30 text-[#00e5ff] text-[10px] font-black uppercase tracking-widest mb-3">
          <ShieldCheck className="w-3.5 h-3.5" />
          Painel Exclusivo • {ADMIN_EMAIL}
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
          Cadastrar / Liberar Aluno
        </h1>
        <p className="text-xs md:text-sm text-white/50 mt-1">
          Digite o e-mail e a senha abaixo para liberar a compra e já criar o login do aluno imediatamente.
        </p>
      </div>

      {/* Form Card */}
      <div className="bg-[#08080c] border border-white/10 rounded-2xl p-6 md:p-8 shadow-2xl">
        <form onSubmit={handleCreateUser} className="space-y-5">
          <div>
            <label className="text-xs font-bold text-white/70 uppercase tracking-wider block mb-2">
              E-mail do Aluno
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@gmail.com"
                className="w-full bg-[#030305] border border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff] transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-white/70 uppercase tracking-wider">
                Senha de Acesso
              </label>
              <button
                type="button"
                onClick={() => setPassword('mvz2026k')}
                className="text-[11px] font-bold text-[#00e5ff] hover:underline cursor-pointer"
              >
                Preencher senha padrão (mvz2026k)
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                className="w-full bg-[#030305] border border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#00e5ff] transition-colors"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3 text-red-400 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successData && (
            <div className="bg-[#00ff66]/10 border border-[#00ff66]/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-[#00ff66] font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>Usuário liberado e cadastrado com sucesso!</span>
              </div>
              <div className="bg-black/40 rounded-lg p-3 text-xs text-white/80 space-y-1 font-mono">
                <div>E-mail: <strong className="text-white">{successData.email}</strong></div>
                <div>Senha: <strong className="text-[#00e5ff]">{successData.password}</strong></div>
              </div>
              {successData.note && (
                <p className="text-[11px] text-amber-300/90 leading-relaxed">
                  {successData.note}
                </p>
              )}
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="w-full py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#00ff66]" />
                    Dados Copiados!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copiar Mensagem com Login e Senha
                  </>
                )}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-xl bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-black text-xs md:text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(0,229,255,0.25)] disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Cadastrando e Liberando...
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                Adicionar Usuário
              </>
            )}
          </button>
        </form>
      </div>

      {/* Recent manual additions */}
      {history.length > 0 && (
        <div className="mt-8 bg-[#08080c] border border-white/10 rounded-2xl p-6">
          <h2 className="text-xs font-black uppercase tracking-widest text-white/50 flex items-center gap-2 mb-4">
            <Clock className="w-3.5 h-3.5 text-[#00e5ff]" />
            Últimos Cadastros Manuais
          </h2>
          <div className="space-y-2.5">
            {history.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#030305] border border-white/5 rounded-xl px-4 py-3 text-xs"
              >
                <div className="flex flex-col">
                  <span className="font-bold text-white">{item.email}</span>
                  <span className="text-white/40 text-[11px]">Senha: {item.password}</span>
                </div>
                <span className="text-[10px] text-white/30 font-mono">{item.createdAt}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
