import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowUpRight, ArrowRight, Bluetooth, Check, ChevronRight, CloudSun, Grid2X2, LayoutDashboard, Menu, Music2, Navigation, Pause, Play, Radio, Settings2, ShieldCheck, SkipBack, SkipForward, Smartphone, Sparkles, Volume2, Wifi, X, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Nexor Launcher — Seu carro. Uma nova experiência." },
    { name: "description", content: "Conheça o conceito do Nexor Launcher: uma experiência automotiva minimalista, intuitiva e com a sua personalidade." },
    { property: "og:title", content: "Nexor Launcher — Uma nova experiência ao dirigir" },
    { property: "og:description", content: "Menos distrações. Mais conexão. Explore a interface do Nexor Launcher." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Index,
});

const tracks = [
  { title: "A estrada é sua", artist: "Nexor Sessions · Vol. 01" },
  { title: "Novos caminhos", artist: "Nexor Sessions · Vol. 02" },
  { title: "Além do horizonte", artist: "Nexor Sessions · Vol. 03" },
];

function Brand({ footer = false }: { footer?: boolean }) {
  return <a href="#inicio" className={`brand ${footer ? "brand-footer" : ""}`} aria-label="Nexor Launcher — início"><span className="brand-symbol" aria-hidden="true">n<span>↗</span></span><span>nexor<span className="brand-caption">LAUNCHER</span></span></a>;
}

function LauncherPreview({ theme }: { theme: string }) {
  const [panel, setPanel] = useState("home");
  const [playing, setPlaying] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [app, setApp] = useState<string | null>(null);
  const track = tracks[trackIndex] ?? tracks[0]!;
  const changeTrack = (direction: number) => setTrackIndex((value) => (value + direction + tracks.length) % tracks.length);
  return <div className={`device theme-${theme}`} aria-label="Demonstração interativa do Nexor Launcher">
    <div className="device-camera" />
    <div className="launcher-screen">
      <aside className="launcher-sidebar">
        <span className="mini-brand" aria-hidden="true">n↗</span>
        {[{ key: "home", icon: LayoutDashboard, label: "Tela inicial" }, { key: "apps", icon: Grid2X2, label: "Aplicativos" }, { key: "music", icon: Music2, label: "Música" }, { key: "settings", icon: Settings2, label: "Ajustes" }].map(({ key, icon: Icon, label }) => <button key={key} className={panel === key ? "active" : ""} onClick={() => { setPanel(key); setApp(null); }} aria-label={label} aria-pressed={panel === key}><Icon size={20} /></button>)}
        <div className="sidebar-bottom"><Bluetooth size={17} /><span className="connection-dot" /></div>
      </aside>
      <div className="launcher-main">
        <div className="launcher-status"><span>SEGUNDA-FEIRA, 28 DE DEZEMBRO</span><span><Bluetooth size={12} /><Wifi size={13} /> <span>20:37</span></span></div>
        <div className="launcher-greeting"><div><span className="greeting-eyebrow">SEU PRÓXIMO DESTINO COMEÇA AQUI</span><h3>{panel === "home" ? "Boa noite, motorista." : panel === "apps" ? "Tudo ao seu alcance." : panel === "music" ? "A sua trilha sonora." : "Do seu jeito."}</h3></div><span className="weather"><CloudSun size={27} /><span>24°<small>São Paulo</small></span></span></div>
        {panel === "home" || panel === "music" ? <div className={`dashboard-grid ${panel === "music" ? "music-expanded" : ""}`}>
          {panel === "home" && <div className="navigation-widget"><div className="widget-label"><Navigation size={14} /> NAVEGAÇÃO <ArrowUpRight size={14} /></div><div className="road-visual" aria-hidden="true"><div className="road-line" /><div className="road-line second" /><span className="road-pin"><Navigation size={23} fill="currentColor" /></span></div><div className="destination"><span>Pronto para ir?</span><small>O próximo caminho é você quem escolhe.</small></div><button onClick={() => setApp("Navegação")} className="destination-button">Escolher destino <ArrowRight size={13} /></button></div>}
          <div className="music-widget"><div className="widget-label"><Music2 size={14} /> SUA MÚSICA <span className="sound-bars"><i /><i /><i /></span></div><div className="album-cover"><span className="album-sun" /><span className="album-hill" /><span className="album-type">NEXOR<br />SESSIONS <small>THE ROAD COLLECTION</small></span></div><div className="track-info"><strong>{track.title}</strong><span>{track.artist}</span></div><div className="music-progress"><span className={playing ? "is-playing" : ""} /></div><div className="music-controls"><span>1:24</span><button aria-label="Faixa anterior" onClick={() => changeTrack(-1)}><SkipBack size={17} fill="currentColor" /></button><button className="play-button" aria-label={playing ? "Pausar música" : "Reproduzir música"} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button><button aria-label="Próxima faixa" onClick={() => changeTrack(1)}><SkipForward size={17} fill="currentColor" /></button><span>3:42</span></div></div>
        </div> : panel === "apps" ? <div className="apps-panel">{[{ name: "Navegação", icon: Navigation }, { name: "Música", icon: Music2 }, { name: "Rádio", icon: Radio }, { name: "Telefone", icon: Smartphone }].map(({ name, icon: Icon }) => <button key={name} onClick={() => setApp(name)}><Icon size={30} /><span>{name}</span></button>)}</div> : <div className="settings-panel"><Settings2 size={35} /><h4>Simples por natureza.</h4><p>Experimente as cores abaixo da tela para encontrar o seu estilo.</p><span><Check size={15} /> Interface de demonstração</span></div>}
        {app && <div className="app-message" role="status"><span><strong>{app}</strong> · Prévia visual. A integração com o veículo não está disponível neste site.</span><button onClick={() => setApp(null)} aria-label="Fechar aviso"><X size={15} /></button></div>}
        <div className="launcher-dock"><span className="dock-app"><Navigation size={17} /> Navegação</span><span className="dock-app"><Music2 size={17} /> Música</span><span className="dock-app"><Smartphone size={17} /> Telefone</span><span className="dock-volume"><Volume2 size={16} /><i /></span></div>
      </div>
    </div>
  </div>;
}

function Index() {
  useEffect(() => {
    // A home page must always open at the top, not at a previously restored section.
    if (window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const [infoOpen, setInfoOpen] = useState(false);
  const [theme, setTheme] = useState("mint");
  const [menuOpen, setMenuOpen] = useState(false);
  const navLinks = [{ label: "O launcher", href: "#launcher" }, { label: "Recursos", href: "#recursos" }, { label: "Teste grátis", href: "/teste-gratis" }, { label: "Comprar", href: "/comprar" }, { label: "Minha conta", href: "/minha-nexor/acesso" }];
  return <div id="inicio">
    <header className="site-header"><div className="header-inner"><Brand /><nav aria-label="Navegação principal" className="desktop-nav">{navLinks.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}</nav><a className="header-cta" href="/comprar">Comprar agora <ArrowUpRight size={15} /></a><button className="mobile-menu-button" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={23} /> : <Menu size={23} />}</button></div>{menuOpen && <nav className="mobile-nav" aria-label="Navegação no celular">{navLinks.map((link) => <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>{link.label}<ArrowUpRight size={17} /></a>)}</nav>}</header>
    <main>
      <section className="hero"><div className="hero-eyebrow"><span /> UMA NOVA DIREÇÃO PARA SUA CENTRAL</div><h1>Seu carro.<br /><span>Uma nova experiência.</span></h1><p>Uma tela inicial pensada para sua central Android.<br />Mais organização, personalização e acesso rápido ao que importa.</p><div className="hero-actions"><a href="/comprar" className="button button-primary">Comprar Nexor Launcher <ArrowUpRight size={18} /></a><a href="/teste-gratis" className="button button-text">Experimentar grátis <ArrowRight size={16} /></a></div><div className="hero-note"><span className="tiny-android"><Smartphone size={13} /></span> Pensado para centrais Android <span className="note-divider" /> Feito para a estrada</div>
      </section>
      <section className="trial-section section-shell" id="teste">
        <div className="trial-copy">
          <span className="eyebrow">EXPERIMENTE ANTES DE DECIDIR</span>
          <h2>Conheça a Nexor<br /><span>por 1 hora, grátis.</span></h2>
          <p>Explore a experiência na sua própria central Android antes de adquirir a licença completa.</p>
          <ul><li><Check size={16} /> 1 hora de acesso para testar</li><li><Check size={16} /> Sem compromisso de compra</li><li><Check size={16} /> Conheça a interface no seu equipamento</li></ul>
          <a className="button button-primary" href="/teste-gratis">Solicitar teste grátis <ArrowUpRight size={18} /></a>
        </div>
        <div className="trial-visual" aria-label="Teste grátis por uma hora">
          <div className="trial-clock"><span>01</span><small>HORA GRÁTIS</small></div>
          <div className="trial-lines"><span /><span /><span /></div>
          <div className="trial-foot"><ShieldCheck size={17} /> Experimente com tranquilidade</div>
        </div>
      </section>
      <section className="product-section" id="launcher" aria-label="Conheça o launcher"><div className="product-canvas"><div className="canvas-topline"><span><span className="live-dot" /> DESIGN QUE ACOMPANHA VOCÊ</span><span>NEXOR / INTERFACE CONCEPT 01</span></div><div className="product-orbit orbit-one" /><div className="product-orbit orbit-two" /><LauncherPreview theme={theme} /><div className="canvas-caption"><span><Sparkles size={15} /> Menos ruído. Mais possibilidades.</span><span>Explore a demonstração interativa <ArrowUpRight size={15} /></span></div></div><div id="personalizacao" className="personalization"><span>Uma interface. <strong>A sua personalidade.</strong></span><div className="theme-options" aria-label="Cor da demonstração">{[{ key: "mint", label: "Verde menta" }, { key: "sand", label: "Areia" }, { key: "blue", label: "Azul" }].map(({ key, label }) => <button key={key} aria-label={label} aria-pressed={theme === key} className={`theme-swatch swatch-${key} ${theme === key ? "selected" : ""}`} onClick={() => setTheme(key)}>{theme === key && <Check size={14} />}</button>)}<span>Escolha seu estilo</span></div></div></section>
      <section className="principles"><span>O ESSENCIAL, NO LUGAR CERTO.</span><p>Tecnologia que não complica.<br /><strong>Uma experiência que faz sentido.</strong></p></section>
      <section className="features section-shell" id="recursos"><div className="section-heading"><div><span className="eyebrow">FEITO PARA O SEU DIA A DIA</span><h2>Menos distrações.<br />Mais conexão.</h2></div><p>Uma interface pensada para deixar o essencial<br className="desktop-break" /> por perto — e o excesso para trás.</p></div><div className="feature-grid">{[{ icon: LayoutDashboard, number: "01", title: "Simples de verdade", text: "Uma tela limpa, com informações claras e atalhos exatamente onde você precisa." }, { icon: Zap, number: "02", title: "Tudo ao seu alcance", text: "Navegação, música e seus aplicativos favoritos reunidos em uma experiência intuitiva." }, { icon: Settings2, number: "03", title: "Com a sua identidade", text: "Cores e detalhes que transformam a central em uma extensão do seu estilo." }].map(({ icon: Icon, number, title, text }) => <article className="feature-card" key={number}><div className="feature-card-top"><span className="feature-icon"><Icon size={24} strokeWidth={1.5} /></span><span className="feature-number">/{number}</span></div><h3>{title}</h3><p>{text}</p><span className="feature-line" /></article>)}</div></section>
      <section className="manifesto section-shell"><div className="manifesto-mark" aria-hidden="true">n↗</div><div><span className="eyebrow">A ESTRADA MUDA. A EXPERIÊNCIA TAMBÉM.</span><h2>Não é só sobre a tela.<br />É sobre o seu caminho.</h2><p>O Nexor nasce de uma ideia simples: a tecnologia deve tornar a sua jornada melhor. Com design intencional, sem excessos e com espaço para o que realmente importa.</p><span className="manifesto-signature"><span /> DESENHADO PARA IR ALÉM</span></div></section>
      <section className="faq section-shell"><div><span className="eyebrow">ANTES DE PEGAR A ESTRADA</span><h2>Bom saber.</h2></div><div className="faq-list">{[{ q: "O que é o Nexor Launcher?", a: "O Nexor Launcher é uma tela inicial para centrais multimídia Android, criada para organizar atalhos e facilitar o acesso aos aplicativos e recursos do veículo." }, { q: "Posso conhecer a interface antes de comprar?", a: "Sim. Explore a demonstração visual nesta página para conhecer a proposta de organização e navegação. Os controles apresentados são ilustrativos e não se conectam à central do veículo." }, { q: "Em quais centrais posso instalar?", a: "O Nexor Launcher foi desenvolvido para centrais multimídia com Android. A compatibilidade pode variar conforme a versão do sistema e as características do equipamento; confira os requisitos antes da instalação." }].map(({ q, a }) => <details key={q}><summary>{q}<ChevronRight size={18} /></summary><p>{a}</p></details>)}</div></section>
      <section className="closing-cta section-shell"><div><span className="eyebrow">PRONTO PARA PERSONALIZAR SUA CENTRAL?</span><h2>Leve a Nexor<br />para o seu painel.</h2></div><div><p>Adquira sua licença digital e receba<br />o acesso ao download após a confirmação.</p><a className="button button-primary" href="/comprar">Comprar Nexor Launcher <ArrowUpRight size={18} /></a></div><span className="cta-decoration" aria-hidden="true">↗</span></section>
    </main>
    <footer className="site-footer section-shell"><div className="footer-top"><Brand footer /><span>Design que move você.</span><a href="#inicio">Voltar ao início <ArrowUpRight size={15} /></a></div><div className="footer-bottom"><span>© 2026 Nexor Launcher. Todos os direitos reservados.</span><span>Interface conceito · Feito com intenção <span className="live-dot" /></span></div></footer>
    <Dialog open={infoOpen} onOpenChange={setInfoOpen}><DialogContent className="project-dialog"><DialogHeader><span className="dialog-icon"><ShieldCheck size={28} /></span><DialogTitle>Uma nova direção. Um projeto em movimento.</DialogTitle><DialogDescription>O Nexor Launcher é uma proposta de experiência para centrais automotivas Android. Você está conhecendo a apresentação visual do projeto.</DialogDescription></DialogHeader><div className="dialog-note"><Check size={18} /><p>A demonstração já está disponível para explorar. O aplicativo, a compatibilidade e a data de lançamento ainda não foram definidos.</p></div><button className="button button-primary" onClick={() => { setInfoOpen(false); document.getElementById("launcher")?.scrollIntoView({ behavior: "smooth" }); }}>Explorar a demonstração <ArrowRight size={17} /></button></DialogContent></Dialog>
  </div>;
}