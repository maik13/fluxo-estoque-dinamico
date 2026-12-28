import { lazy, Suspense, useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MenuPrincipal } from '@/components/gestao-estoque/MenuPrincipal';
import { TabelaEstoque } from '@/components/gestao-estoque/TabelaEstoque';
import { TabelaMovimentacoes } from '@/components/gestao-estoque/TabelaMovimentacoes';
import { PainelGerencialAcesso } from '@/components/gestao-estoque/PainelGerencialAcesso';
import { VisaoProjetos } from '@/components/gestao-estoque/VisaoProjetos';
import { Mensagens } from '@/components/gestao-estoque/Mensagens';
import { CentralCotacoes } from '@/components/gestao-estoque/CentralCotacoes';
import { PosicaoEstoquePatrimonio } from '@/components/gestao-estoque/PosicaoEstoquePatrimonio';
import { VisaoGeralEstoque } from '@/components/gestao-estoque/VisaoGeralEstoque';
import { NavegacaoLateralEstoque } from '@/components/gestao-estoque/NavegacaoLateralEstoque';
import { Configuracoes } from '@/components/gestao-estoque/Configuracoes';
import { Producao } from '@/components/producao/Producao';
import { Financeiro } from '@/components/financeiro/Financeiro';
import { GestaoBoletos, useAcessoBoletos } from '@/components/boletos/GestaoBoletos';
import { CentralNotificacoes } from '@/components/notificacoes/CentralNotificacoes';
import MeuPonto from '@/components/rh/MeuPonto';
import ControlePontoEspelho from '@/components/rh/ControlePontoEspelho';
import RHInformacoes from '@/components/rh/RHInformacoes';
import { AprovacoesPontoTab, RegistrosPontoTab } from '@/components/rh/ControlePontoAbas';
import { PrimeiroAcessoSenha } from '@/components/auth/PrimeiroAcessoSenha';
import { Package, LogOut, BarChart3, FileSpreadsheet, Loader2, Factory } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { SeletorEstoque } from '@/components/gestao-estoque/SeletorEstoque';
import { EstoqueProvider } from '@/contexts/EstoqueContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useSolicitacoesMaterialPendentes } from '@/hooks/useSolicitacoesMaterialPendentes';
import { useSolicitacoesCotacaoPendentes } from '@/hooks/useSolicitacoesCotacaoPendentes';
import { useMensagensNaoLidas } from '@/hooks/useMensagensNaoLidas';

const AcompanhamentoPedidoIntegrado = lazy(() =>
  import('@/components/integracoes/AcompanhamentoPedidoIntegrado').then((module) => ({
    default: module.AcompanhamentoPedidoIntegrado,
  })),
);
const Planejamento2Integrado = lazy(() =>
  import('@/components/integracoes/Planejamento2Integrado').then((module) => ({
    default: module.Planejamento2Integrado,
  })),
);
const CalendarioFotosProducao = lazy(() =>
  import('@/components/producao/CalendarioFotosProducao').then((module) => ({
    default: module.CalendarioFotosProducao,
  })),
);

const ImagensOPIntegrado = lazy(() =>
  import('@/components/integracoes/ImagensOPIntegrado').then((module) => ({
    default: module.ImagensOPIntegrado,
  })),
);

const ModuloIntegradoFallback = () => (
  <div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-muted-foreground">
    <Loader2 className="h-4 w-4 animate-spin" />
    Carregando módulo...
  </div>
);

const Index = () => {
  const [etapaFotos, setEtapaFotos] = useState<'inicio' | 'gerencial' | 'bi' | 'imagens'>('inicio');
  const [tabAtiva, setTabAtiva] = useState('visao-geral');
  const [abrirAlertasBoletosToken, setAbrirAlertasBoletosToken] = useState(0);
  const [boletosAlertasCount, setBoletosAlertasCount] = useState(0);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [tabPonto, setTabPonto] = useState('espelho');
  const { session, loading, signOut } = useAuth();
  const {
    isGestor,
    isEstoquista,
    canManageStock,
    canManageSettings,
    canSolicitacaoMaterial,
    canAccessManagerial,
    canAccessProjects,
    canApontarProducao,
    canConferirProducao,
    canViewBIProducao,
    canConfigurarProducao,
    canAccessFinanceiro,
    hasPermission,
    isAdmin,
    userProfile,
    loading: loadingPermissoes,
  } = usePermissions();
  const showBoletos = useAcessoBoletos(Boolean(session), Boolean(userProfile?.ativo && isAdmin()));
  const podeGerenciarSolicitacoesMaterial = canSolicitacaoMaterial();
  const { pendentesCount: solicitacoesPendentesCount } = useSolicitacoesMaterialPendentes({
    enabled: podeGerenciarSolicitacoesMaterial,
  });
  const { naoLidas: mensagensNaoLidasCount } = useMensagensNaoLidas();
  const podeGerenciarCotacoes = isAdmin() || isGestor() || isEstoquista() || hasPermission('compras.pedidos.criar');
  const { pendentesCount: solicitacoesCotacaoPendentesCount } = useSolicitacoesCotacaoPendentes({
    enabled: podeGerenciarCotacoes,
  });
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !session) navigate('/auth');
  }, [loading, session, navigate]);

  useEffect(() => {
    const abrirMensagens = (event?: Event) => {
      const customEvent = event as CustomEvent<{ threadId?: string }>;
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'mensagens');
      if (customEvent?.detail?.threadId) {
        url.searchParams.set('thread', customEvent.detail.threadId);
      }
      window.history.replaceState({}, '', url);
      setTabAtiva('mensagens');
    };

    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') === 'mensagens') {
      setTabAtiva('mensagens');
    }

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'OPEN_MESSAGES') return;
      abrirMensagens(new CustomEvent('abrir-mensagens', {
        detail: { threadId: event.data?.threadId },
      }));
    };

    window.addEventListener('abrir-mensagens', abrirMensagens as EventListener);
    navigator.serviceWorker?.addEventListener('message', handleServiceWorkerMessage);

    return () => {
      window.removeEventListener('abrir-mensagens', abrirMensagens as EventListener);
      navigator.serviceWorker?.removeEventListener('message', handleServiceWorkerMessage);
    };
  }, []);


  useEffect(() => {
    void carregarLogo();

    const atualizarLogo = (event: Event) => {
      const customEvent = event as CustomEvent<{ url?: string }>;
      if (customEvent.detail?.url) {
        setLogoUrl(customEvent.detail.url);
      } else {
        void carregarLogo();
      }
    };

    window.addEventListener('branding-logo-updated', atualizarLogo);
    return () => window.removeEventListener('branding-logo-updated', atualizarLogo);
  }, []);

  const carregarLogo = async () => {
    try {
      const { data, error } = await supabase.storage.from('branding').list('', { limit: 1 });
      if (error) throw error;
      if (data && data.length > 0) {
        const logoFile = data[0];
        const { data: publicUrlData } = supabase.storage.from('branding').getPublicUrl(logoFile.name);
        const versao = encodeURIComponent(logoFile.updated_at || logoFile.created_at || String(Date.now()));
        setLogoUrl(`${publicUrlData.publicUrl}?v=${versao}`);
      }
    } catch (error) {
      console.error('Erro ao carregar logo:', error);
    }
  };

  if (!loading && session && !loadingPermissoes && userProfile?.deve_trocar_senha) {
    return <PrimeiroAcessoSenha />;
  }

  const somenteFotos = session?.user.email?.trim().toLowerCase() === 'contato@rharleno.com.br';

  return (
    <EstoqueProvider>
      <div className="min-h-screen bg-background overflow-x-hidden">
        <div
          className="sticky top-0 z-40 border-b"
          style={{
            background: 'linear-gradient(180deg, hsl(224 32% 9%), hsl(222 28% 7%))',
            borderBottomColor: 'hsl(145 72% 42% / 0.2)',
            boxShadow: '0 1px 0 hsl(145 72% 42% / 0.15), 0 4px 24px hsl(222 28% 4% / 0.6)',
          }}
        >
          <div className="px-4 py-3 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {logoUrl && <img src={logoUrl} alt="Logo" className="h-10 w-auto object-contain flex-shrink-0 drop-shadow-lg" />}
              <div className="min-w-0">
                <h1
                  className="text-lg font-bold leading-tight truncate"
                  style={{
                    background: 'linear-gradient(135deg, hsl(145 72% 62%), hsl(186 72% 57%))',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                  }}
                >
                  <span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 align-middle text-primary shadow-[inset_0_1px_0_hsl(var(--primary)/0.2)]">
                    <Factory className="h-4 w-4 stroke-[2]" aria-hidden="true" />
                  </span>
                  Almoxarifado
                </h1>
                <p className="text-xs text-muted-foreground hidden sm:block">Sistema de gestão de materiais</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {!somenteFotos && <SeletorEstoque />}
              {!somenteFotos && <CentralNotificacoes
                mostrarBoletos={showBoletos}
                solicitacoesMaterial={solicitacoesPendentesCount}
                solicitacoesCotacao={solicitacoesCotacaoPendentesCount}
                mensagensNaoLidas={mensagensNaoLidasCount}
                onQuantidadeBoletosChange={setBoletosAlertasCount}
                onAbrirBoletos={() => { setAbrirAlertasBoletosToken(token => token + 1); setTabAtiva('boletos'); }}
                onAbrirSolicitacoes={() => setTabAtiva('menu')}
                onAbrirCotacoes={() => setTabAtiva('cotacoes')}
                onAbrirMensagens={() => setTabAtiva('mensagens')}
              />}
              {session?.user?.email && (
                <span className="hidden md:flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/60 border border-border rounded-lg px-3 py-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                  {session.user.email}
                </span>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={signOut}
                className="text-muted-foreground hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline ml-1">Sair</span>
              </Button>
            </div>
          </div>
        </div>

        {somenteFotos ? (
          <div className="lg:flex">
            <aside className="border-b p-4 lg:min-h-[calc(100vh-65px)] lg:w-72 lg:border-b-0 lg:border-r">
              <Button variant={etapaFotos === 'inicio' ? 'ghost' : 'secondary'} className="w-full justify-start" onClick={() => setEtapaFotos('gerencial')}>
                <BarChart3 className="mr-2 h-4 w-4" /> Gerencial
              </Button>
            </aside>
            <main className="min-w-0 flex-1 space-y-5 p-4 lg:p-6">
              {loading || loadingPermissoes ? <ModuloIntegradoFallback /> : !canViewBIProducao() ? (
                <p role="alert">Sua conta está sem acesso às imagens de produção.</p>
              ) : (
                <>
                  <nav aria-label="Localização" className="flex flex-wrap items-center gap-2 text-sm">
                    <Button variant="link" size="sm" onClick={() => setEtapaFotos('gerencial')}>Gerencial</Button>
                    {(etapaFotos === 'bi' || etapaFotos === 'imagens') && (
                      <><span aria-hidden="true">/</span><Button variant="link" size="sm" onClick={() => setEtapaFotos('bi')}>BI Produção</Button></>
                    )}
                    {etapaFotos === 'imagens' && <span aria-current="page">/ Imagens de OP</span>}
                  </nav>
                  {etapaFotos === 'inicio' && <h2 className="text-xl font-semibold">Bem-vindo ao Fluxo de Estoque</h2>}
                  {etapaFotos === 'gerencial' && <Button variant="outline" onClick={() => setEtapaFotos('bi')}><Factory className="mr-2 h-4 w-4" />BI Produção</Button>}
                  {etapaFotos === 'bi' && <Button variant="outline" onClick={() => setEtapaFotos('imagens')}>Imagens de OP</Button>}
                  {etapaFotos === 'imagens' && (
                    <Suspense fallback={<ModuloIntegradoFallback />}>
                      <CalendarioFotosProducao filtros={{}} />
                    </Suspense>
                  )}
                </>
              )}
            </main>
          </div>
        ) : (() => {
          const showEstoque = canManageStock();
          const showMovimentacoes = canManageStock();
          const podeGerenciarConfiguracoes = isGestor() || canManageSettings();
          const showSolicitantes = isEstoquista();
          const showConfiguracoes = podeGerenciarConfiguracoes;
          const podeVerGerencialAlmoxarifado = canAccessManagerial();
          const podeVerBIProducao = canViewBIProducao();
          const showGerencial = podeVerGerencialAlmoxarifado || podeVerBIProducao;
          const showProjetos = canAccessProjects();
          const showProducao = canApontarProducao() || canConferirProducao() || canConfigurarProducao();
          const showFinanceiro = canAccessFinanceiro();
          const showCotacoes = isAdmin() || isGestor() || isEstoquista() || hasPermission('compras.pedidos.criar');
          const showAcompanhamentoPedido = hasPermission('acompanhamento.acessar');
          const showPlanejamento2 = hasPermission('planejamento2.acessar');
          const showImagensOP = hasPermission('imagensop.acessar');
          const showMeuPonto = hasPermission('ponto.registrar');
          const showControlePonto = isAdmin() || hasPermission('ponto.visualizar') || hasPermission('ponto.gerenciar') || hasPermission('ponto.aprovar');
          const showRHInformacoes = isAdmin() || hasPermission('rh.acessar') || hasPermission('rh.colaboradores.visualizar') || hasPermission('rh.colaboradores.gerenciar') || hasPermission('rh.jornadas.gerenciar') || hasPermission('rh.feriados.gerenciar');
          const somenteBIProducao = podeVerBIProducao && !podeVerGerencialAlmoxarifado;

          return (
            <div className="lg:flex">
              <NavegacaoLateralEstoque
                tabAtiva={tabAtiva}
                onNavigate={setTabAtiva}
                showEstoque={showEstoque}
                showMovimentacoes={showMovimentacoes}
                showSolicitantes={showSolicitantes}
                showGerencial={showGerencial}
                showProjetos={showProjetos}
                showProducao={showProducao}
                showFinanceiro={showFinanceiro}
                showBoletos={showBoletos}
                boletosAlertasCount={boletosAlertasCount}
                showCotacoes={showCotacoes}
                showAcompanhamentoPedido={showAcompanhamentoPedido}
                showPlanejamento2={showPlanejamento2}
                showImagensOP={showImagensOP}
                showMeuPonto={showMeuPonto}
                showControlePonto={showControlePonto}
                showRHInformacoes={showRHInformacoes}
                showConfiguracoes={showConfiguracoes}
                solicitacoesPendentesCount={solicitacoesPendentesCount}
                solicitacoesCotacaoPendentesCount={solicitacoesCotacaoPendentesCount}
                mensagensNaoLidasCount={mensagensNaoLidasCount}
                somenteBIProducao={somenteBIProducao}
              />

              <main className="min-w-0 flex-1">
                <div className="w-full px-4 py-4 lg:px-6 lg:py-6">
                  <Tabs value={tabAtiva} onValueChange={setTabAtiva} className="w-full">
                    <TabsContent value="visao-geral" className="mt-0 space-y-6">
                      <VisaoGeralEstoque
                        onAbrirEstoque={showEstoque ? () => setTabAtiva('estoque') : undefined}
                        onAbrirMovimentacoes={showMovimentacoes ? () => setTabAtiva('movimentacoes') : undefined}
                        onAbrirMenu={() => setTabAtiva('menu')}
                        onAbrirProjetos={showProjetos ? () => setTabAtiva('projetos') : undefined}
                      />
                    </TabsContent>

                    <TabsContent value="menu" className="mt-0 space-y-6">
                      <MenuPrincipal
                        onAbrirGerencial={() => setTabAtiva('gerencial')}
                        onAbrirProjetos={() => setTabAtiva('projetos')}
                        onAbrirMensagens={() => setTabAtiva('mensagens')}
                        onAbrirCotacoes={showCotacoes ? () => setTabAtiva('cotacoes') : undefined}
                        solicitacoesCotacaoPendentesCount={solicitacoesCotacaoPendentesCount}
                        onAbrirProducao={() => setTabAtiva('producao')}
                      />
                      {somenteBIProducao && (
                        <button
                          type="button"
                          onClick={() => setTabAtiva('gerencial')}
                          className="w-full rounded-xl border border-blue-500/30 bg-blue-500/5 p-5 text-left transition hover:border-blue-500 hover:bg-blue-500/10"
                        >
                          <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-blue-500/10 p-2"><BarChart3 className="h-5 w-5 text-blue-500" /></div>
                            <div>
                              <p className="font-semibold text-blue-500">BI Produção</p>
                              <p className="text-sm text-muted-foreground">Acesso exclusivo aos indicadores gerenciais da produção.</p>
                            </div>
                          </div>
                        </button>
                      )}
                    </TabsContent>

                    {showGerencial && <TabsContent value="gerencial" className="mt-0 space-y-6"><PainelGerencialAcesso /></TabsContent>}
                    {showProjetos && <TabsContent value="projetos" className="mt-0 space-y-6"><VisaoProjetos /></TabsContent>}
                    {showProducao && <TabsContent value="producao" className="mt-0 space-y-6"><Producao /></TabsContent>}
                    {showAcompanhamentoPedido && (
                      <TabsContent value="acompanhamento-pedido" className="mt-0 space-y-6">
                        <Suspense fallback={<ModuloIntegradoFallback />}>
                          <AcompanhamentoPedidoIntegrado />
                        </Suspense>
                      </TabsContent>
                    )}
                    {showPlanejamento2 && (
                      <TabsContent value="planejamento-2" className="mt-0 space-y-6">
                        <Suspense fallback={<ModuloIntegradoFallback />}>
                          <Planejamento2Integrado />
                        </Suspense>
                      </TabsContent>
                    )}
                    {showImagensOP && (
                      <TabsContent value="imagens-op" className="mt-0 space-y-6">
                        <Suspense fallback={<ModuloIntegradoFallback />}>
                          <ImagensOPIntegrado />
                        </Suspense>
                      </TabsContent>
                    )}
                    {showCotacoes && <TabsContent value="cotacoes" className="mt-0 space-y-6"><CentralCotacoes /></TabsContent>}
                    {showFinanceiro && <TabsContent value="financeiro" className="mt-0 space-y-6"><Financeiro /></TabsContent>}
                     {showBoletos && <TabsContent value="boletos" className="mt-0 space-y-6"><GestaoBoletos abrirAlertasToken={abrirAlertasBoletosToken} /></TabsContent>}
                    {showMeuPonto && <TabsContent value="meu-ponto" className="mt-0 space-y-6"><MeuPonto /></TabsContent>}
                    {showControlePonto && (
  <TabsContent value="controle-ponto" className="mt-0 space-y-6">
    <Tabs value={tabPonto} onValueChange={setTabPonto}>
      <TabsList className="h-auto flex-wrap">
        <TabsTrigger value="espelho">Espelho de Ponto</TabsTrigger>
        {showMeuPonto && <TabsTrigger value="meu-ponto">Meu Ponto</TabsTrigger>}
        {(isAdmin() || hasPermission('ponto.aprovar')) && <TabsTrigger value="aprovacoes">Aprovações</TabsTrigger>}
        {(isAdmin() || hasPermission('ponto.gerenciar')) && <TabsTrigger value="registros">Registros</TabsTrigger>}
      </TabsList>
      <TabsContent value="espelho" className="mt-6"><ControlePontoEspelho /></TabsContent>
      {showMeuPonto && <TabsContent value="meu-ponto" className="mt-6"><MeuPonto /></TabsContent>}
      {(isAdmin() || hasPermission('ponto.aprovar')) && <TabsContent value="aprovacoes" className="mt-6"><AprovacoesPontoTab /></TabsContent>}
      {(isAdmin() || hasPermission('ponto.gerenciar')) && <TabsContent value="registros" className="mt-6"><RegistrosPontoTab /></TabsContent>}
    </Tabs>
  </TabsContent>
)}
                    {showRHInformacoes && <TabsContent value="rh-informacoes" className="mt-0 space-y-6"><RHInformacoes /></TabsContent>}

                    {showEstoque && (
                      <TabsContent value="estoque" className="mt-0 space-y-6">
                        <Tabs defaultValue="estoque-operacional" className="w-full">
                          <TabsList className="inline-flex h-auto mb-4 p-1">
                            <TabsTrigger value="estoque-operacional" className="flex items-center gap-2 px-4 py-2">
                              <Package className="h-4 w-4" />Estoque operacional
                            </TabsTrigger>
                            <TabsTrigger value="posicao-patrimonial" className="flex items-center gap-2 px-4 py-2">
                              <FileSpreadsheet className="h-4 w-4" />Posição patrimonial
                            </TabsTrigger>
                          </TabsList>

                          <TabsContent value="estoque-operacional" className="mt-0 space-y-6">
                            <TabelaEstoque onAbrirRetirada={() => setTabAtiva('menu')} />
                          </TabsContent>

                          <TabsContent value="posicao-patrimonial" className="mt-0 space-y-6">
                            <PosicaoEstoquePatrimonio />
                          </TabsContent>
                        </Tabs>
                      </TabsContent>
                    )}

                    {showMovimentacoes && <TabsContent value="movimentacoes" className="mt-0 space-y-6"><TabelaMovimentacoes /></TabsContent>}
                    {showSolicitantes && (
                      <TabsContent value="solicitantes" className="mt-0 space-y-6">
                        <Configuracoes modoPagina somenteSolicitantes />
                      </TabsContent>
                    )}
                    {showConfiguracoes && (
                      <TabsContent value="configuracoes" className="mt-0 space-y-6">
                        <Configuracoes modoPagina />
                      </TabsContent>
                    )}
                    <TabsContent value="mensagens" className="mt-0 space-y-6"><Mensagens /></TabsContent>
                  </Tabs>
                </div>
              </main>
            </div>
          );
        })()}
      </div>
    </EstoqueProvider>
  );
};

export default Index;
