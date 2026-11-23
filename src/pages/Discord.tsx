import React from 'react';
import {
  Radio,
  BellRing,
  CalendarClock,
  ShieldCheck,
  Sparkles,
  Lock,
  Users,
  Video,
  CheckCircle2
} from 'lucide-react';

function DiscordLogo({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

export function Discord() {
  const steps = [
    {
      icon: CalendarClock,
      step: '01',
      title: 'Agendamento Oficial',
      description:
        'Sempre que uma nova call estratégica, análise de operações ou mentoria em grupo for marcada, atualizaremos o cronograma oficial aqui.'
    },
    {
      icon: BellRing,
      step: '02',
      title: 'Notificação na Plataforma',
      description:
        'Você será avisado diretamente nesta central com antecedência, incluindo data, horário e tema do encontro para se programar.'
    },
    {
      icon: Video,
      step: '03',
      title: 'Link de Acesso Ao Vivo',
      description:
        'No momento da reunião, o link oficial de acesso será liberado nesta página para você assistir e participar ao vivo no Discord.'
    }
  ];

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 relative animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Ambient Background Glows */}
      <div className="absolute -top-16 -left-16 w-80 h-80 bg-[#5865F2]/15 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute top-32 -right-16 w-80 h-80 bg-[#00e5ff]/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Header Section */}
      <div className="mb-10 relative z-10">
        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#5865F2]/10 border border-[#5865F2]/30 backdrop-blur-md mb-6 shadow-xl">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#5865F2] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#5865F2]" />
          </span>
          <span className="text-[10px] md:text-xs font-black tracking-[0.2em] text-[#9aa4ff] uppercase">
            Central de Transmissões • Discord Live
          </span>
        </div>

        <h1 className="text-3xl md:text-5xl lg:text-6xl font-black text-white tracking-tighter mb-4 leading-[1.06]">
          Reuniões & Calls{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#5865F2] via-[#7c87ff] to-[#00e5ff]">
            Ao Vivo no Discord
          </span>
        </h1>

        <p className="text-white/60 text-sm md:text-base max-w-2xl font-medium leading-relaxed">
          Acompanhe os avisos oficiais dos encontros exclusivos da Comunidade MVZ e acesse as salas de transmissão em tempo real.
        </p>
      </div>

      {/* Main Official Notice Card */}
      <div className="relative z-10 rounded-[28px] md:rounded-[36px] p-[1px] overflow-hidden shadow-[0_25px_70px_-15px_rgba(88,101,242,0.25)] mb-8">
        <div className="absolute inset-0 bg-gradient-to-br from-[#5865F2]/60 via-[#00e5ff]/25 to-white/5" />

        <div className="relative bg-[#07070c] rounded-[27px] md:rounded-[35px] p-6 md:p-12 overflow-hidden border border-white/5">
          {/* Decorative Watermark */}
          <DiscordLogo className="absolute -right-10 -bottom-10 w-64 h-64 md:w-80 md:h-80 text-[#5865F2]/[0.04] -rotate-12 pointer-events-none" />
          <div className="absolute -top-28 right-12 w-72 h-72 bg-[#5865F2]/15 rounded-full blur-[100px] pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="flex-1 max-w-2xl">
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <div className="w-14 h-14 rounded-2xl bg-[#5865F2]/15 border border-[#5865F2]/35 flex items-center justify-center shadow-[0_0_30px_rgba(88,101,242,0.25)]">
                  <DiscordLogo className="w-7 h-7 text-[#7c87ff]" />
                </div>

                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-black uppercase tracking-widest text-white/80">
                  <Radio className="w-3.5 h-3.5 text-[#00e5ff]" />
                  Canal Oficial da Comunidade
                </div>
              </div>

              <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight mb-4 leading-snug">
                Comunicado Oficial sobre Reuniões Ao Vivo
              </h2>

              <p className="text-white/80 text-sm md:text-lg leading-relaxed font-medium mb-6">
                Toda vez que agendarmos novas mentorias ou formos realizar reuniões estratégicas dentro da comunidade,{' '}
                <span className="text-white font-bold underline decoration-[#5865F2]/60 underline-offset-4">
                  você será notificado diretamente nesta página
                </span>
                , onde disponibilizaremos o{' '}
                <span className="text-[#00e5ff] font-bold">
                  link oficial de acesso
                </span>{' '}
                para você assistir e participar da reunião ao vivo no Discord.
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-white/55 font-semibold">
                <span className="inline-flex items-center gap-2 bg-white/[0.03] border border-white/10 px-3.5 py-2 rounded-xl">
                  <CheckCircle2 className="w-4 h-4 text-[#00e5ff]" />
                  Avisos antecipados na plataforma
                </span>
                <span className="inline-flex items-center gap-2 bg-white/[0.03] border border-white/10 px-3.5 py-2 rounded-xl">
                  <Users className="w-4 h-4 text-[#7c87ff]" />
                  Exclusivo para membros ativos
                </span>
              </div>
            </div>

            {/* Live Room Status Panel */}
            <div className="w-full lg:w-[360px] shrink-0 bg-[#030306]/90 backdrop-blur-xl border border-white/10 rounded-3xl p-6 flex flex-col justify-between shadow-2xl">
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-white/10">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">
                    Status da Transmissão
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    Aguardando Agenda
                  </span>
                </div>

                <h3 className="text-base font-black text-white mb-2">
                  Sala de Reunião • Discord MVZ
                </h3>
                <p className="text-xs text-white/50 leading-relaxed mb-6">
                  No momento não há nenhuma transmissão em andamento. Assim que a próxima reunião for iniciada, o botão abaixo liberará sua entrada imediata.
                </p>
              </div>

              <div className="space-y-3">
                <div className="w-full py-4 px-5 rounded-2xl bg-white/[0.04] border border-white/10 text-white/50 font-black text-[11px] uppercase tracking-[0.16em] flex items-center justify-center gap-2.5 select-none">
                  <Lock className="w-4 h-4 text-[#7c87ff]" />
                  Link Liberado nos Dias de Call
                </div>
                <p className="text-[11px] text-center text-white/35 font-medium">
                  Fique atento também ao sino de notificações no topo da plataforma.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How It Works Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 relative z-10 mb-8">
        {steps.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="group bg-[#090910] border border-white/5 hover:border-[#5865F2]/40 rounded-3xl p-6 md:p-7 transition-all duration-300 hover:-translate-y-1 shadow-xl relative overflow-hidden"
            >
              <div className="flex items-center justify-between mb-5">
                <div className="w-12 h-12 rounded-2xl bg-[#5865F2]/10 border border-[#5865F2]/25 flex items-center justify-center group-hover:bg-[#5865F2]/20 transition-colors">
                  <Icon className="w-5 h-5 text-[#7c87ff]" />
                </div>
                <span className="text-xs font-black tracking-[0.2em] text-white/20 group-hover:text-[#00e5ff]/60 transition-colors">
                  ETAPA {item.step}
                </span>
              </div>

              <h3 className="text-lg font-black text-white mb-2">
                {item.title}
              </h3>
              <p className="text-xs md:text-sm text-white/55 leading-relaxed">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Bottom Security / Info Callout */}
      <div className="relative z-10 rounded-2xl bg-white/[0.02] border border-white/10 p-5 md:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="w-11 h-11 rounded-xl bg-[#00e5ff]/10 border border-[#00e5ff]/25 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5 text-[#00e5ff]" />
        </div>
        <div className="flex-1">
          <h4 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
            Acesso Oficial e Organizado
            <Sparkles className="w-3.5 h-3.5 text-[#00e5ff]" />
          </h4>
          <p className="text-xs text-white/50 leading-relaxed">
            Todos os encontros ao vivo da comunidade são comunicados exclusivamente por aqui para garantir que você tenha sempre o link atualizado da sala e não perca nenhum alinhamento estratégico.
          </p>
        </div>
      </div>
    </div>
  );
}
