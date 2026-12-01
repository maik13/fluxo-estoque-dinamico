import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Settings, User, Palette, FileText, Download, Upload, Plus, Trash2, Database, Wrench, Tag, Pencil, X, CheckCircle, XCircle, Search, Printer, RefreshCw, Sparkles, AlertTriangle } from 'lucide-react';
import { userCreationSchema } from '@/schemas/validation';
import { supabase } from '@/integrations/supabase/client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { usePermissions } from '@/hooks/usePermissions';
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext';
import { GuiaImportacaoExcel } from './GuiaImportacaoExcel';
import { UsuariosList } from './UsuariosList';
import { PermissoesPanel } from './PermissoesPanel';
import { AuditLogViewer } from './AuditLogViewer';
import { useToast } from '@/hooks/use-toast';
import { codigoSolicitanteProntoParaCracha, imprimirCrachaSolicitante } from '@/utils/crachaSolicitante';

interface ConfiguracoesProps {
  onConfigChange?: () => void;
  modoPagina?: boolean;
  somenteSolicitantes?: boolean;
}

export const Configuracoes = ({ onConfigChange, modoPagina = false, somenteSolicitantes = false }: ConfiguracoesProps) => {
  const { toast } = useToast();
  const { canCreateUsers } = usePermissions();
  const {
    estoques,
    subcategorias,
    categorias,
    categoriasSubcategorias,
    tiposOperacao,
    solicitantes,
    locaisUtilizacao,
    obterEstoquesAtivos,
    obterSubcategoriasAtivas,
    obterCategoriasAtivas,
    obterTiposOperacaoAtivos,
    obterSolicitantesAtivos,
    obterLocaisUtilizacaoAtivos,
    obterCategoriasUnicas,
    obterCategoriasDaSubcategoria,
    adicionarEstoque,
    removerEstoque,
    adicionarCategoria,
    removerCategoria,
    adicionarSubcategoria,
    editarSubcategoria,
    vincularSubcategoriaACategorias,
    removerSubcategoria,
    adicionarTipoOperacao,
    editarTipoOperacao,
    removerTipoOperacao,
    adicionarSolicitante,
    editarSolicitante,
    gerarNovoCodigoSolicitante,
    removerSolicitante,
    adicionarLocalUtilizacao,
    editarLocalUtilizacao,
    removerLocalUtilizacao,
    gruposProjeto,
    adicionarGrupoProjeto,
    editarGrupoProjeto,
    removerGrupoProjeto,
  } = useConfiguracoes();

  const [configuracao, setConfiguracao] = useState(() => {
    const salvo = localStorage.getItem('almoxarifado-theme');
    const tema = salvo === 'dark' || salvo === 'light'
      ? salvo
      : (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    return {
      tema,
      notificacoes: true,
      alertaEstoqueBaixo: true,
      backupAutomatico: false,
    };
  });

  const [novoUsuario, setNovoUsuario] = useState({
    nome: '',
    email: '',
    senha: '',
    tipo: 'estoquista',
  });
  const [perfisAcesso, setPerfisAcesso] = useState<{ tipo_usuario: string }[]>([]);

  const [novoEstoque, setNovoEstoque] = useState({
    nome: '',
    descricao: '',
  });

  const [novaCategoria, setNovaCategoria] = useState('');
  
  const [novaSubcategoria, setNovaSubcategoria] = useState({
    nome: '',
    categorias: [] as string[], // Array de IDs de categorias
  });

  const [selecionandoCategorias, setSelecionandoCategorias] = useState(false);

  const [editandoSubcategoria, setEditandoSubcategoria] = useState<{
    id: string;
    nome: string;
    categorias: string[]; // Array de IDs de categorias
  } | null>(null);

  const [novoTipoOperacao, setNovoTipoOperacao] = useState({
    nome: '',
    tipo: 'saida' as 'entrada' | 'saida',
    descricao: '',
  });

  const [editandoTipoOperacao, setEditandoTipoOperacao] = useState<{
    id: string;
    nome: string;
    tipo: 'entrada' | 'saida';
    descricao: string;
  } | null>(null);

  const [novoSolicitante, setNovoSolicitante] = useState({
    nome: '',
    codigoBarras: '',
  });

  const [editandoSolicitante, setEditandoSolicitante] = useState<{
    id: string;
    nome: string;
    codigoBarras: string;
  } | null>(null);
  const [gerandoCodigoSolicitanteId, setGerandoCodigoSolicitanteId] = useState<string | null>(null);

  const contagemCodigosSolicitantes = useMemo(() => {
    const contagem = new Map<string, number>();
    solicitantes.forEach((solicitante) => {
      const codigo = (solicitante.codigoBarras || '').trim();
      if (!codigo) return;
      contagem.set(codigo, (contagem.get(codigo) || 0) + 1);
    });
    return contagem;
  }, [solicitantes]);

  const solicitanteProntoParaCracha = (codigo?: string) => {
    const normalizado = (codigo || '').trim();
    return codigoSolicitanteProntoParaCracha(normalizado)
      && (contagemCodigosSolicitantes.get(normalizado) || 0) === 1;
  };

  const [novoLocal, setNovoLocal] = useState<{ nome: string; groupId?: string }>({
    nome: '',
  });

  const [editandoLocal, setEditandoLocal] = useState<{
    id: string;
    nome: string;
    groupId?: string;
  } | null>(null);

  const [novoGrupo, setNovoGrupo] = useState({
    nome: '',
  });

  const [editandoGrupo, setEditandoGrupo] = useState<{
    id: string;
    nome: string;
  } | null>(null);

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [corrigindoAcertos, setCorrigindoAcertos] = useState(false);
  const [itensParaCorrigir, setItensParaCorrigir] = useState<any[] | null>(null);
  const [buscandoItens, setBuscandoItens] = useState(false);
  const [itensSelecionados, setItensSelecionados] = useState<Set<string>>(new Set());
  const [filtroCategoria, setFiltroCategoria] = useState<string>('Todos');
  const [buscaLocal, setBuscaLocal] = useState('');

  const handleTemaChange = (tema: 'light' | 'dark') => {
    setConfiguracao(prev => ({ ...prev, tema }));
    document.documentElement.classList.toggle('dark', tema === 'dark');
    document.documentElement.style.colorScheme = tema;
    localStorage.setItem('almoxarifado-theme', tema);
    window.dispatchEvent(new CustomEvent('almoxarifado-theme-change', { detail: tema }));
    onConfigChange?.();
  };

  const carregarPerfisAcesso = async () => {
    const { data, error } = await (supabase as any)
      .from('permissoes_tipo_usuario')
      .select('tipo_usuario')
      .order('tipo_usuario');
    if (!error) setPerfisAcesso(data ?? []);
  };

  useEffect(() => {
    void carregarPerfisAcesso();
  }, []);

  // Validações em tempo real da senha
  const senhaValidations = {
    minLength: novoUsuario.senha.length >= 8,
    hasUppercase: /[A-Z]/.test(novoUsuario.senha),
    hasLowercase: /[a-z]/.test(novoUsuario.senha),
    hasNumber: /[0-9]/.test(novoUsuario.senha),
  };
  const senhaValida = Object.values(senhaValidations).every(Boolean);

  const handleCadastroUsuario = async () => {
    // Validar com Zod antes de enviar
    const validationResult = userCreationSchema.safeParse({
      email: novoUsuario.email,
      password: novoUsuario.senha,
      nome: novoUsuario.nome,
      tipo: novoUsuario.tipo || 'estoquista',
    });

    if (!validationResult.success) {
      const errorMessages = validationResult.error.errors.map(e => e.message).join(', ');
      toast({
        title: "Erro de validação",
        description: errorMessages,
        variant: "destructive",
      });
      return;
    }

    try {
      // Verificar duplicidade de email em profiles
      const { data: existingUser } = await supabase
        .from('profiles')
        .select('email')
        .eq('email', novoUsuario.email)
        .maybeSingle();

      if (existingUser) {
        toast({
          title: "Email já existe",
          description: "Já existe um usuário cadastrado com este email.",
          variant: "destructive",
        });
        return;
      }

      // Criar usuário via Edge Function com Service Role
      const { data, error } = await supabase.functions.invoke('admin-create-user', {
        body: {
          email: novoUsuario.email,
          password: novoUsuario.senha,
          nome: novoUsuario.nome,
          tipo: novoUsuario.tipo,
        },
      });

      if (error) {
        // Tentar extrair mensagem detalhada do erro
        const errorBody = await error.context?.json?.() || {};
        const errorMessage = errorBody?.errors?.join(', ') || errorBody?.message || error.message || 'Erro ao cadastrar';
        throw new Error(errorMessage);
      }

      if (data?.success) {
        toast({
          title: "Usuário cadastrado!",
          description: `Usuário ${novoUsuario.nome} foi cadastrado com sucesso.`,
        });
        setNovoUsuario({ nome: '', email: '', senha: '', tipo: 'estoquista' });
        window.dispatchEvent(new CustomEvent('usuarios-atualizados'));
      } else {
        const errorMessage = data?.errors?.join(', ') || data?.message || 'Não foi possível cadastrar o usuário.';
        toast({
          title: "Falha no cadastro",
          description: errorMessage,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Erro:', error);
      toast({
        title: "Erro ao cadastrar",
        description: error?.message || 'Ocorreu um erro ao cadastrar o usuário.',
        variant: "destructive",
      });
    }
  };

  const handleCadastroEstoque = () => {
    if (!novoEstoque.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do estoque.",
        variant: "destructive",
      });
      return;
    }

    adicionarEstoque(novoEstoque.nome, novoEstoque.descricao);
    setNovoEstoque({ nome: '', descricao: '' });
    onConfigChange?.();
  };

  const handleCadastroCategoria = async () => {
    if (!novaCategoria) {
      toast({
        title: "Campo obrigatório",
        description: "Digite o nome da categoria.",
        variant: "destructive",
      });
      return;
    }

    // Verifica se categoria já existe
    const categoriasExistentes = obterCategoriasUnicas();
    if (categoriasExistentes.some(c => c.nome.toUpperCase() === novaCategoria.toUpperCase())) {
      toast({
        title: "Categoria já existe",
        description: "Esta categoria já está cadastrada.",
        variant: "destructive",
      });
      return;
    }

    await adicionarCategoria(novaCategoria.toUpperCase());
    setNovaCategoria('');
    onConfigChange?.();
  };

  const handleCadastroSubcategoria = async () => {
    if (!novaSubcategoria.nome) {
      toast({
        title: "Campo obrigatório",
        description: "Digite o nome da subcategoria.",
        variant: "destructive",
      });
      return;
    }

    await adicionarSubcategoria(novaSubcategoria.nome, novaSubcategoria.categorias);
    setNovaSubcategoria({ nome: '', categorias: [] });
    onConfigChange?.();
  };

  const handleExcluirCategoria = async (categoriaId: string) => {
    const categoria = categorias.find(c => c.id === categoriaId);
    if (!categoria) return;

    const confirmar = window.confirm(
      `Deseja realmente excluir a categoria "${categoria.nome}"? Todas as subcategorias vinculadas serão desvinculadas.`
    );
    if (!confirmar) return;

    await removerCategoria(categoriaId);
    onConfigChange?.();
  };

  const handleEditarSubcategoria = async () => {
    if (!editandoSubcategoria) return;

    if (!editandoSubcategoria.nome) {
      toast({
        title: "Campo obrigatório",
        description: "Digite o nome da subcategoria.",
        variant: "destructive",
      });
      return;
    }

    const sucesso = await editarSubcategoria(
      editandoSubcategoria.id,
      editandoSubcategoria.nome
    );

    if (sucesso) {
      // Atualizar vínculos de categorias
      await vincularSubcategoriaACategorias(editandoSubcategoria.id, editandoSubcategoria.categorias);
      setEditandoSubcategoria(null);
      onConfigChange?.();
    }
  };

  const handleCadastroTipoOperacao = () => {
    if (!novoTipoOperacao.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome da operação.",
        variant: "destructive",
      });
      return;
    }

    adicionarTipoOperacao(novoTipoOperacao.nome, novoTipoOperacao.tipo, novoTipoOperacao.descricao);
    setNovoTipoOperacao({ nome: '', tipo: 'saida', descricao: '' });
    onConfigChange?.();
  };

  const handleEditarTipoOperacao = async () => {
    if (!editandoTipoOperacao) return;

    if (!editandoTipoOperacao.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome da operação.",
        variant: "destructive",
      });
      return;
    }

    const sucesso = await editarTipoOperacao(
      editandoTipoOperacao.id,
      editandoTipoOperacao.nome,
      editandoTipoOperacao.tipo,
      editandoTipoOperacao.descricao
    );

    if (sucesso) {
      setEditandoTipoOperacao(null);
      onConfigChange?.();
    }
  };

  const handleCadastroSolicitante = async () => {
    if (!novoSolicitante.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do solicitante.",
        variant: "destructive",
      });
      return;
    }

    await adicionarSolicitante(novoSolicitante.nome);
    setNovoSolicitante({ nome: '', codigoBarras: '' });
    onConfigChange?.();
  };

  const handleGerarCodigoSolicitante = async (
    id: string,
    nome: string,
    codigoAtual?: string,
  ) => {
    const possuiCodigoPronto = solicitanteProntoParaCracha(codigoAtual);
    if (
      possuiCodigoPronto
      && !window.confirm(
        `Gerar um novo código para ${nome}? O código atual deixará de ser válido para novas retiradas/devoluções.`,
      )
    ) {
      return;
    }

    setGerandoCodigoSolicitanteId(id);
    try {
      await gerarNovoCodigoSolicitante(id);
      onConfigChange?.();
    } finally {
      setGerandoCodigoSolicitanteId(null);
    }
  };

  const handleImprimirCrachaSolicitante = (nome: string, codigo?: string) => {
    const normalizado = (codigo || '').trim();
    if (!solicitanteProntoParaCracha(normalizado)) {
      toast({
        title: 'Gere um código válido primeiro',
        description: 'O crachá exige um código único de 8 dígitos.',
        variant: 'destructive',
      });
      return;
    }

    try {
      imprimirCrachaSolicitante(nome, normalizado);
    } catch (error: any) {
      toast({
        title: 'Não foi possível imprimir o crachá',
        description: error?.message || 'Verifique se o navegador permite abrir a janela de impressão.',
        variant: 'destructive',
      });
    }
  };

  const handleEditarSolicitante = async () => {
    if (!editandoSolicitante) return;

    if (!editandoSolicitante.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do solicitante.",
        variant: "destructive",
      });
      return;
    }

    const sucesso = await editarSolicitante(
      editandoSolicitante.id,
      editandoSolicitante.nome,
      editandoSolicitante.codigoBarras
    );

    if (sucesso) {
      setEditandoSolicitante(null);
      onConfigChange?.();
    }
  };

  const handleCadastroLocal = async () => {
    if (!novoLocal.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do local.",
        variant: "destructive",
      });
      return;
    }

    await adicionarLocalUtilizacao(novoLocal.nome, novoLocal.groupId);
    setNovoLocal({ nome: '', groupId: undefined } as any);
    onConfigChange?.();
  };

  const handleEditarLocal = async () => {
    if (!editandoLocal) return;

    if (!editandoLocal.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do local.",
        variant: "destructive",
      });
      return;
    }

    const sucesso = await editarLocalUtilizacao(
      editandoLocal.id,
      editandoLocal.nome,
      editandoLocal.groupId
    );

    if (sucesso) {
      setEditandoLocal(null);
      onConfigChange?.();
    }
  };

  const handleCadastroGrupo = async () => {
    if (!novoGrupo.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do grupo.",
        variant: "destructive",
      });
      return;
    }

    await adicionarGrupoProjeto(novoGrupo.nome);
    setNovoGrupo({ nome: '' });
    onConfigChange?.();
  };

  const handleEditarGrupo = async () => {
    if (!editandoGrupo) return;

    if (!editandoGrupo.nome) {
      toast({
        title: "Nome obrigatório",
        description: "Digite o nome do grupo.",
        variant: "destructive",
      });
      return;
    }

    const sucesso = await editarGrupoProjeto(
      editandoGrupo.id,
      editandoGrupo.nome
    );

    if (sucesso) {
      setEditandoGrupo(null);
      onConfigChange?.();
    }
  };

  const handleExportarDados = () => {
    toast({
      title: "Exportação iniciada",
      description: "Os dados estão sendo exportados...",
    });
  };

  const handleImportarDados = () => {
    toast({
      title: "Importação iniciada",
      description: "Os dados estão sendo importados...",
    });
  };

  const handleUploadLogo = async () => {
    if (!logoFile) {
      toast({
        title: "Selecione um arquivo",
        description: "Escolha uma imagem para o logo do sistema.",
        variant: "destructive",
      });
      return;
    }

    setUploadingLogo(true);
    try {
      const fileExt = logoFile.name.split('.').pop();
      const fileName = `logo.${fileExt}`;

      // Remover logo anterior se existir
      const { data: existingFiles } = await supabase.storage
        .from('branding')
        .list();

      if (existingFiles && existingFiles.length > 0) {
        for (const file of existingFiles) {
          await supabase.storage.from('branding').remove([file.name]);
        }
      }

      // Upload do novo logo
      const { error: uploadError } = await supabase.storage
        .from('branding')
        .upload(fileName, logoFile, { upsert: true });

      if (uploadError) throw uploadError;

      // Obter URL pública sem reaproveitar a imagem anterior do cache do navegador.
      const { data } = supabase.storage.from('branding').getPublicUrl(fileName);
      const publicUrlAtualizada = `${data.publicUrl}?v=${Date.now()}`;
      setLogoUrl(publicUrlAtualizada);
      window.dispatchEvent(new CustomEvent('branding-logo-updated', {
        detail: { url: publicUrlAtualizada },
      }));

      toast({
        title: "Logo atualizado!",
        description: "O logo do sistema foi atualizado com sucesso.",
      });

      setLogoFile(null);
    } catch (error: any) {
      console.error('Erro ao fazer upload:', error);
      toast({
        title: "Erro no upload",
        description: error.message || "Não foi possível fazer upload do logo.",
        variant: "destructive",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const carregarLogo = async () => {
    try {
      const { data: files } = await supabase.storage.from('branding').list();

      if (files && files.length > 0) {
        const logoFile = files[0];
        const { data } = supabase.storage.from('branding').getPublicUrl(logoFile.name);
        const versao = encodeURIComponent(logoFile.updated_at || logoFile.created_at || String(Date.now()));
        setLogoUrl(`${data.publicUrl}?v=${versao}`);
      }
    } catch (error) {
      console.error('Erro ao carregar logo:', error);
    }
  };

  // Carregar logo ao montar o componente
  useEffect(() => {
    carregarLogo();
  }, []);

  const itensFiltrados = useMemo(() => {
    if (!itensParaCorrigir) return null;
    if (filtroCategoria === 'Todos') return itensParaCorrigir;
    return itensParaCorrigir.filter(item => {
      const tipo = item.item_snapshot?.tipoItem || 'Outros';
      if (filtroCategoria === 'Outros') {
        return tipo !== 'Ferramenta' && tipo !== 'Insumo';
      }
      return tipo === filtroCategoria;
    });
  }, [itensParaCorrigir, filtroCategoria]);

  const locaisFiltrados = useMemo(() => {
    const normalizar = (valor: string) =>
      valor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR');

    const termo = normalizar(buscaLocal.trim());
    if (!termo) return locaisUtilizacao;

    return locaisUtilizacao.filter((local) => {
      const grupoNome = local.group_id
        ? gruposProjeto.find((grupo) => grupo.id === local.group_id)?.nome || ''
        : '';

      return normalizar(`${local.nome} ${grupoNome}`).includes(termo);
    });
  }, [buscaLocal, gruposProjeto, locaisUtilizacao]);

  const handleToggleSelectAll = (checked: boolean) => {
    if (!itensFiltrados) return;
    if (checked) {
      const newSet = new Set(itensSelecionados);
      itensFiltrados.forEach(item => newSet.add(item.id));
      setItensSelecionados(newSet);
    } else {
      const newSet = new Set(itensSelecionados);
      itensFiltrados.forEach(item => newSet.delete(item.id));
      setItensSelecionados(newSet);
    }
  };

  const handleToggleSelectItem = (id: string, checked: boolean) => {
    const newSet = new Set(itensSelecionados);
    if (checked) {
      newSet.add(id);
    } else {
      newSet.delete(id);
    }
    setItensSelecionados(newSet);
  };

  const handleImprimirLista = () => {
    if (!itensFiltrados || itensFiltrados.length === 0) return;
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Por favor, permita pop-ups para imprimir.');
      return;
    }

    const html = `
      <html>
        <head>
          <title>Relatório de Acertos Pendentes</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; border-bottom: 1px solid #ccc; padding-bottom: 10px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 12px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; }
            .right { text-align: right; }
          </style>
        </head>
        <body>
          <h1>Relatório de Acertos Pendentes (${filtroCategoria}) - ${new Date().toLocaleString('pt-BR')}</h1>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Nome do Item</th>
                <th>Data da Movimentação</th>
                <th>Operação Original</th>
                <th class="right">Qtd (Saída)</th>
                <th>Observações</th>
              </tr>
            </thead>
            <tbody>
              ${itensFiltrados.map(item => {
                const tipoOp = tiposOperacao.find(t => t.id === item.tipo_operacao_id);
                return `
                  <tr>
                    <td>${item.item_snapshot?.codigoBarras || '-'}</td>
                    <td>${item.item_snapshot?.nome || 'Desconhecido'}</td>
                    <td>${new Date(item.created_at).toLocaleString('pt-BR')}</td>
                    <td>${tipoOp ? tipoOp.nome : 'Nenhuma'}</td>
                    <td class="right">${item.quantidade}</td>
                    <td>${item.observacoes || '-'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `;
    
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handleBuscarItensParaCorrigir = async () => {
    setBuscandoItens(true);
    try {
      const { data, error } = await supabase
        .from('movements')
        .select('id, created_at, quantidade, observacoes, item_snapshot, tipo_operacao_id')
        .eq('tipo', 'SAIDA')
        .is('local_utilizacao_id', null)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setItensParaCorrigir(data || []);
      setItensSelecionados(new Set());
      setFiltroCategoria('Todos');
    } catch (error: any) {
      toast({
        title: "Erro ao buscar itens",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setBuscandoItens(false);
    }
  };

  const handleCorrigirAcertosAntigos = async () => {
    if (itensSelecionados.size === 0) {
      toast({ title: "Aviso", description: "Selecione pelo menos um item para corrigir.", variant: "default" });
      return;
    }
    const confirmar = window.confirm(
      `Isso vai classificar os ${itensSelecionados.size} itens selecionados como 'Saída para acerto'. Deseja continuar?`
    );
    if (!confirmar) return;

    setCorrigindoAcertos(true);
    try {
      let tipoOperacaoId = null;
      let tipoOperacaoNome = 'Saída para acerto';
      
      const tipoExiste = tiposOperacao.find(t => t.nome.toLowerCase() === 'saída para acerto' || t.nome.toLowerCase() === 'saida para acerto');
      if (tipoExiste) {
        tipoOperacaoId = tipoExiste.id;
        tipoOperacaoNome = tipoExiste.nome;
      }

      const { error } = await supabase
        .from('movements')
        .update({
          tipo_operacao_id: tipoOperacaoId,
        })
        .in('id', Array.from(itensSelecionados));

      if (error) throw error;
      
      toast({
        title: "Sucesso!",
        description: `Os ${itensSelecionados.size} acertos antigos selecionados foram corrigidos com sucesso.`,
      });
      setItensSelecionados(new Set());
      handleBuscarItensParaCorrigir();
      onConfigChange?.();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message || "Erro ao atualizar banco de dados",
        variant: "destructive"
      });
    } finally {
      setCorrigindoAcertos(false);
    }
  };

  const conteudoConfiguracoes = (
    <>
        <Tabs defaultValue={somenteSolicitantes ? 'solicitantes' : (canCreateUsers() ? 'usuarios' : 'solicitantes')} className="w-full">
          <TabsList className={somenteSolicitantes ? 'grid w-full grid-cols-1 gap-1' : 'grid w-full grid-cols-11 gap-1'}>
            {!somenteSolicitantes && canCreateUsers() && <TabsTrigger value="usuarios" className="text-xs">Usuários</TabsTrigger>}
            <TabsTrigger value="solicitantes" className="text-xs">Solicitantes</TabsTrigger>
            {!somenteSolicitantes && <TabsTrigger value="grupos" className="text-xs">Grupos</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="locais" className="text-xs">Locais</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="estoques" className="text-xs">Estoques</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="subcategorias" className="text-xs">Subcategorias</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="tipos-operacao" className="text-xs">Operações</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="importacao" className="text-xs">Importação</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="logo" className="text-xs">Logo</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="tema" className="text-xs">Tema</TabsTrigger>}
            {!somenteSolicitantes && <TabsTrigger value="auditoria" className="text-xs text-info">Auditoria</TabsTrigger>}
          </TabsList>

          {/* Aba Usuários */}
          {canCreateUsers() && <TabsContent value="usuarios" className="space-y-4">
            {/* Cadastro de Usuário */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  Cadastrar Novo Usuário
                </CardTitle>
                <CardDescription>
                  Adicione novos usuários ao sistema
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="nomeUsuario">Nome Completo</Label>
                    <Input
                      id="nomeUsuario"
                      value={novoUsuario.nome}
                      onChange={(e) => setNovoUsuario(prev => ({ ...prev, nome: e.target.value }))}
                      placeholder="Nome do usuário"
                    />
                  </div>
                  <div>
                    <Label htmlFor="emailUsuario">Email</Label>
                    <Input
                      id="emailUsuario"
                      type="email"
                      value={novoUsuario.email}
                      onChange={(e) => setNovoUsuario(prev => ({ ...prev, email: e.target.value }))}
                      placeholder="email@exemplo.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="senhaUsuario">Senha provisória</Label>
                    <Input
                      id="senhaUsuario"
                      type="password"
                      value={novoUsuario.senha}
                      onChange={(e) => setNovoUsuario(prev => ({ ...prev, senha: e.target.value }))}
                      placeholder="Mínimo 8 caracteres"
                    />
                    {novoUsuario.senha.length > 0 && (
                      <div className="text-xs space-y-1 p-2 bg-muted rounded-md">
                        <p className="font-medium text-muted-foreground">Requisitos da senha:</p>
                        <div className="grid grid-cols-2 gap-1">
                          <span className={`flex items-center gap-1 ${senhaValidations.minLength ? 'text-green-600' : 'text-destructive'}`}>
                            {senhaValidations.minLength ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            8+ caracteres
                          </span>
                          <span className={`flex items-center gap-1 ${senhaValidations.hasUppercase ? 'text-green-600' : 'text-destructive'}`}>
                            {senhaValidations.hasUppercase ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            Letra maiúscula
                          </span>
                          <span className={`flex items-center gap-1 ${senhaValidations.hasLowercase ? 'text-green-600' : 'text-destructive'}`}>
                            {senhaValidations.hasLowercase ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            Letra minúscula
                          </span>
                          <span className={`flex items-center gap-1 ${senhaValidations.hasNumber ? 'text-green-600' : 'text-destructive'}`}>
                            {senhaValidations.hasNumber ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            Número
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="tipoUsuario">Perfil de Acesso</Label>
                    <Select value={novoUsuario.tipo} onOpenChange={(aberto) => { if (aberto) void carregarPerfisAcesso(); }} onValueChange={(value) => setNovoUsuario(prev => ({ ...prev, tipo: value }))}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o perfil" />
                      </SelectTrigger>
                      <SelectContent>
                        {perfisAcesso.map((perfil) => (
                          <SelectItem key={perfil.tipo_usuario} value={perfil.tipo_usuario}>
                            {perfil.tipo_usuario.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button 
                  onClick={handleCadastroUsuario} 
                  className="w-full"
                  disabled={!novoUsuario.nome || !novoUsuario.email || !senhaValida}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Usuário
                </Button>
              </CardContent>
            </Card>

            {/* Lista de Usuários */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Usuários Cadastrados
                </CardTitle>
                <CardDescription>
                  Visualize e gerencie os usuários do sistema
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <UsuariosList />
              </CardContent>
            </Card>

            {/* Painel de Permissões */}
            <PermissoesPanel />
          </TabsContent>}

          {/* Aba Solicitantes */}
          <TabsContent value="solicitantes" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Gerenciar Solicitantes
                </CardTitle>
                <CardDescription>
                  Cadastre solicitantes de material
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="nomeSolicitante">Nome do Solicitante</Label>
                    <Input
                      id="nomeSolicitante"
                      value={novoSolicitante.nome}
                      onChange={(e) => setNovoSolicitante(prev => ({ ...prev, nome: e.target.value }))}
                      placeholder="Nome completo"
                    />
                  </div>
                  <div>
                    <Label>Código de Barras</Label>
                    <div className="h-10 rounded-md border bg-muted/40 px-3 flex items-center gap-2 text-sm text-muted-foreground">
                      <Sparkles className="h-4 w-4 text-primary" />
                      Gerado automaticamente ao cadastrar
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-primary/20 bg-primary/5 p-3">
                  <p className="text-sm font-medium">Códigos e crachás</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Cada novo solicitante recebe um código único de 8 dígitos. Nos cadastros antigos,
                    use “Gerar código” quando o número estiver fora do padrão ou repetido. Depois,
                    “Imprimir crachá” gera o cartão com nome, código de barras e número legível.
                  </p>
                </div>
                <Button onClick={handleCadastroSolicitante} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Solicitante
                </Button>
                
                <Separator />
                
                <div className="space-y-2">
                  <h4 className="font-medium">Solicitantes Cadastrados</h4>
                  <div className="space-y-2">
                    {solicitantes.length === 0 ? (
                      <div className="text-center p-8 border rounded bg-muted/30">
                        <User className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">
                          Nenhum solicitante cadastrado ainda.
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Cadastre um solicitante usando o formulário acima.
                        </p>
                      </div>
                    ) : (
                      solicitantes.map((solicitante) => {
                        const codigo = (solicitante.codigoBarras || '').trim();
                        const codigoFormatoValido = codigoSolicitanteProntoParaCracha(codigo);
                        const codigoDuplicado = Boolean(codigo)
                          && (contagemCodigosSolicitantes.get(codigo) || 0) > 1;
                        const prontoParaCracha = codigoFormatoValido && !codigoDuplicado;

                        return (
                          <div key={solicitante.id} className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 border rounded">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">{solicitante.nome}</Badge>
                              {codigo ? (
                                <Badge variant="outline" className="font-mono">
                                  🔢 {codigo}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-amber-600 border-amber-500/40">
                                  Sem código
                                </Badge>
                              )}
                              {!codigoFormatoValido && (
                                <Badge variant="outline" className="text-amber-600 border-amber-500/40">
                                  <AlertTriangle className="h-3 w-3 mr-1" />
                                  Precisa gerar 8 dígitos
                                </Badge>
                              )}
                              {codigoDuplicado && (
                                <Badge variant="outline" className="text-destructive border-destructive/40">
                                  <AlertTriangle className="h-3 w-3 mr-1" />
                                  Código duplicado
                                </Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <Button
                                variant={prontoParaCracha ? 'outline' : 'default'}
                                size="sm"
                                disabled={gerandoCodigoSolicitanteId === solicitante.id}
                                onClick={() => void handleGerarCodigoSolicitante(
                                  solicitante.id,
                                  solicitante.nome,
                                  solicitante.codigoBarras,
                                )}
                              >
                                <RefreshCw className={`h-4 w-4 mr-2 ${gerandoCodigoSolicitanteId === solicitante.id ? 'animate-spin' : ''}`} />
                                {prontoParaCracha ? 'Novo código' : 'Gerar código'}
                              </Button>

                              <Button
                                variant="outline"
                                size="sm"
                                disabled={!prontoParaCracha}
                                onClick={() => handleImprimirCrachaSolicitante(
                                  solicitante.nome,
                                  solicitante.codigoBarras,
                                )}
                              >
                                <Printer className="h-4 w-4 mr-2" />
                                Imprimir crachá
                              </Button>

                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditandoSolicitante({
                                  id: solicitante.id,
                                  nome: solicitante.nome,
                                  codigoBarras: solicitante.codigoBarras || ''
                                })}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removerSolicitante(solicitante.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Dialog de Edição */}
            <Dialog open={!!editandoSolicitante} onOpenChange={(open) => !open && setEditandoSolicitante(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Editar Solicitante</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="editNomeSolicitante">Nome do Solicitante</Label>
                    <Input
                      id="editNomeSolicitante"
                      value={editandoSolicitante?.nome || ''}
                      onChange={(e) => setEditandoSolicitante(prev => 
                        prev ? { ...prev, nome: e.target.value } : null
                      )}
                      placeholder="Nome completo"
                    />
                  </div>
                  <div>
                    <Label>Código de Barras</Label>
                    <div className="h-10 rounded-md border bg-muted/40 px-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-sm">
                        {editandoSolicitante?.codigoBarras || 'Sem código'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Use “Gerar código” na lista para alterar.
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setEditandoSolicitante(null)}>
                      Cancelar
                    </Button>
                    <Button onClick={handleEditarSolicitante}>
                      Salvar Alterações
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Aba Grupos de Projeto */}
          <TabsContent value="grupos" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Gerenciar Grupos de Projeto
                </CardTitle>
                <CardDescription>
                  Agrupe múltiplos projetos/locais para rastreabilidade consolidada
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="nomeGrupo">Nome do Grupo</Label>
                  <Input
                    id="nomeGrupo"
                    value={novoGrupo.nome}
                    onChange={(e) => setNovoGrupo(prev => ({ ...prev, nome: e.target.value }))}
                    placeholder="Ex: PÁSCOA 2024, NATAL, OBRA X"
                  />
                </div>
                <Button onClick={handleCadastroGrupo} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Grupo
                </Button>
                
                <Separator />
                
                <div className="space-y-2">
                  <h4 className="font-medium">Grupos Cadastrados</h4>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {gruposProjeto.length === 0 ? (
                      <p className="text-center p-4 text-muted-foreground italic">Nenhum grupo cadastrado</p>
                    ) : (
                      gruposProjeto.map((grupo) => (
                        <div key={grupo.id} className="flex items-center justify-between p-2 border rounded">
                          <span className="font-medium">{grupo.nome}</span>
                          <div className="flex gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditandoGrupo({
                                id: grupo.id,
                                nome: grupo.nome
                              })}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removerGrupoProjeto(grupo.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Dialog de Edição de Grupo */}
            <Dialog open={!!editandoGrupo} onOpenChange={(open) => !open && setEditandoGrupo(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Editar Grupo de Projeto</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="editNomeGrupo">Nome do Grupo</Label>
                    <Input
                      id="editNomeGrupo"
                      value={editandoGrupo?.nome || ''}
                      onChange={(e) => setEditandoGrupo(prev => 
                        prev ? { ...prev, nome: e.target.value } : null
                      )}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setEditandoGrupo(null)}>
                      Cancelar
                    </Button>
                    <Button onClick={handleEditarGrupo}>
                      Salvar Alterações
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Aba Locais de Utilização */}
          <TabsContent value="locais" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Tag className="h-5 w-5" />
                  Gerenciar Locais de Utilização
                </CardTitle>
                <CardDescription>
                  Cadastre locais onde os materiais serão utilizados (padrão: CÓDIGO - Nome)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="nomeLocal">Nome do Local</Label>
                    <Input
                      id="nomeLocal"
                      value={novoLocal.nome}
                      onChange={(e) => setNovoLocal(prev => ({ ...prev, nome: e.target.value }))}
                      placeholder="Nome completo do local"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="grupoLocal">Grupo do Projeto (Opcional)</Label>
                    <SearchableSelect
                      value={(novoLocal as any).groupId || 'nenhum'}
                      onValueChange={(value) => setNovoLocal(prev => ({ ...prev, groupId: value === 'nenhum' ? undefined : value } as any))}
                      placeholder="Selecione um grupo"
                      searchPlaceholder="Buscar grupo do projeto..."
                      options={[
                        { value: 'nenhum', label: 'Nenhum Grupo' },
                        ...gruposProjeto.map((g) => ({ value: g.id, label: g.nome })),
                      ]}
                    />
                  </div>
                </div>
                <Button onClick={handleCadastroLocal} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Local
                </Button>
                
                <Separator />
                
                <div className="space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <h4 className="font-medium">Locais Cadastrados</h4>
                    <span className="text-xs text-muted-foreground">
                      {locaisFiltrados.length} de {locaisUtilizacao.length} local(is)
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={buscaLocal}
                      onChange={(e) => setBuscaLocal(e.target.value)}
                      placeholder="Buscar local ou grupo..."
                      className="pl-9"
                      aria-label="Buscar local ou grupo"
                    />
                  </div>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {locaisFiltrados.length === 0 ? (
                      <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                        Nenhum local encontrado para esta busca.
                      </div>
                    ) : (
                      locaisFiltrados.map((local) => (
                        <div key={local.id} className="flex items-center justify-between p-2 border rounded">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{local.nome}</span>
                            {local.group_id && (
                              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                                📦 {gruposProjeto.find(g => g.id === local.group_id)?.nome || 'Grupo carregando...'}
                              </Badge>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditandoLocal({
                                id: local.id,
                                nome: local.nome,
                                groupId: local.group_id
                              })}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removerLocalUtilizacao(local.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Dialog de Edição */}
            <Dialog open={!!editandoLocal} onOpenChange={(open) => !open && setEditandoLocal(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Editar Local de Utilização</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="editNomeLocal">Nome do Local</Label>
                    <Input
                      id="editNomeLocal"
                      value={editandoLocal?.nome || ''}
                      onChange={(e) => setEditandoLocal(prev => 
                        prev ? { ...prev, nome: e.target.value } : null
                      )}
                      placeholder="Nome completo do local"
                    />
                  </div>
                  <div>
                    <Label htmlFor="editGrupoLocal">Grupo do Projeto</Label>
                    <SearchableSelect
                      value={editandoLocal?.groupId || 'nenhum'}
                      onValueChange={(value) => setEditandoLocal(prev =>
                        prev ? { ...prev, groupId: value === 'nenhum' ? undefined : value } : null
                      )}
                      placeholder="Selecione um grupo"
                      searchPlaceholder="Buscar grupo do projeto..."
                      options={[
                        { value: 'nenhum', label: 'Nenhum Grupo' },
                        ...gruposProjeto.map((g) => ({ value: g.id, label: g.nome })),
                      ]}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setEditandoLocal(null)}>
                      Cancelar
                    </Button>
                    <Button onClick={handleEditarLocal}>
                      Salvar Alterações
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Aba Estoques */}
          <TabsContent value="estoques" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Gerenciar Estoques
                </CardTitle>
                <CardDescription>
                  Cadastre e gerencie múltiplos estoques
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="nomeEstoque">Nome do Estoque</Label>
                    <Input
                      id="nomeEstoque"
                      value={novoEstoque.nome}
                      onChange={(e) => setNovoEstoque(prev => ({ ...prev, nome: e.target.value }))}
                      placeholder="Ex: Estoque Principal"
                    />
                  </div>
                  <div>
                    <Label htmlFor="descricaoEstoque">Descrição</Label>
                    <Input
                      id="descricaoEstoque"
                      value={novoEstoque.descricao}
                      onChange={(e) => setNovoEstoque(prev => ({ ...prev, descricao: e.target.value }))}
                      placeholder="Descrição do estoque"
                    />
                  </div>
                </div>
                <Button onClick={handleCadastroEstoque} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Estoque
                </Button>
                
                <Separator />
                
                <div className="space-y-2">
                  <h4 className="font-medium">Estoques Cadastrados</h4>
                  <div className="space-y-2">
                    {estoques.map((estoque) => (
                      <div key={estoque.id} className="flex items-center justify-between p-2 border rounded">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">{estoque.nome}</Badge>
                          {estoque.descricao && <span className="text-sm text-muted-foreground">{estoque.descricao}</span>}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removerEstoque(estoque.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Aba Subcategorias */}
          <TabsContent value="subcategorias" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Tag className="h-5 w-5" />
                  Gerenciar Categorias e Subcategorias
                </CardTitle>
                <CardDescription>
                  Cadastre categorias e subcategorias para organizar melhor os itens
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Cadastro de Categoria */}
                <div className="space-y-2">
                  <h4 className="font-medium">1. Cadastrar Nova Categoria</h4>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Input
                        id="nomeCategoria"
                        value={novaCategoria}
                        onChange={(e) => setNovaCategoria(e.target.value)}
                        placeholder="Ex: INSUMO, FERRAMENTA, EPI"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        Digite o nome da categoria principal
                      </p>
                    </div>
                    <Button onClick={handleCadastroCategoria}>
                      <Plus className="h-4 w-4 mr-2" />
                      Cadastrar Categoria
                    </Button>
                  </div>
                </div>

                <Separator />

                {/* Cadastro de Subcategoria */}
                <div className="space-y-2">
                  <h4 className="font-medium">2. Cadastrar Nova Subcategoria</h4>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Input
                        id="nomeSubcategoria"
                        value={novaSubcategoria.nome}
                        onChange={(e) => setNovaSubcategoria(prev => ({ ...prev, nome: e.target.value }))}
                        placeholder="Ex: Parafuso, Chave, Luva"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        Digite o nome da subcategoria (vinculação com categoria será feita depois)
                      </p>
                    </div>
                    <Button onClick={handleCadastroSubcategoria}>
                      <Plus className="h-4 w-4 mr-2" />
                      Cadastrar Subcategoria
                    </Button>
                  </div>
                </div>

                <Separator />

                {/* Categorias Cadastradas */}
                <div className="space-y-2">
                  <h4 className="font-medium">Categorias Cadastradas</h4>
                  <div className="flex flex-wrap gap-2">
                    {obterCategoriasUnicas().map((categoria) => (
                      <Badge key={categoria.id} variant="default" className="text-sm flex items-center gap-2">
                        {categoria.nome}
                        <button
                          onClick={() => handleExcluirCategoria(categoria.id)}
                          className="ml-1 hover:text-destructive transition-colors"
                          title="Excluir categoria"
                          aria-label={`Excluir categoria ${categoria.nome}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                    {obterCategoriasUnicas().length === 0 && (
                      <p className="text-sm text-muted-foreground">Nenhuma categoria cadastrada</p>
                    )}
                  </div>
                </div>
                
                <Separator />
                
                {/* Vincular Subcategorias */}
                <div className="space-y-2">
                  <h4 className="font-medium">3. Vincular Subcategorias às Categorias</h4>
                  <div className="space-y-2">
                    {subcategorias.map((subcategoria) => {
                      const categoriasVinculadas = obterCategoriasDaSubcategoria(subcategoria.id);
                      return (
                        <div key={subcategoria.id} className="flex items-center gap-4 p-3 border rounded">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary">{subcategoria.nome}</Badge>
                              {categoriasVinculadas.length > 0 ? (
                                <span className="text-sm text-muted-foreground">
                                  → vinculada a: <strong>{categoriasVinculadas.map(c => c.nome).join(', ')}</strong>
                                </span>
                              ) : (
                                <span className="text-sm text-yellow-600">
                                  → sem categoria
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditandoSubcategoria({
                                id: subcategoria.id,
                                nome: subcategoria.nome,
                                categorias: categoriasVinculadas.map(c => c.id)
                              })}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removerSubcategoria(subcategoria.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    {subcategorias.length === 0 && (
                      <p className="text-sm text-muted-foreground">Nenhuma subcategoria cadastrada</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Dialog de Edição de Subcategoria */}
            <Dialog open={!!editandoSubcategoria} onOpenChange={(open) => !open && setEditandoSubcategoria(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Editar Subcategoria</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="editNomeSubcategoria">Nome da Subcategoria</Label>
                    <Input
                      id="editNomeSubcategoria"
                      value={editandoSubcategoria?.nome || ''}
                      onChange={(e) => setEditandoSubcategoria(prev => 
                        prev ? { ...prev, nome: e.target.value } : null
                      )}
                      placeholder="Nome da subcategoria"
                    />
                  </div>
                  <div>
                    <Label>Categorias (selecione uma ou mais)</Label>
                    <div className="mt-2 space-y-2 max-h-[300px] overflow-y-auto border rounded-md p-3">
                      {obterCategoriasUnicas().map((categoria) => {
                        const isChecked = editandoSubcategoria?.categorias.includes(categoria.id) || false;
                        return (
                          <div key={categoria.id} className="flex items-center space-x-2">
                            <Checkbox
                              id={`cat-${categoria.id}`}
                              checked={isChecked}
                              onCheckedChange={(checked) => {
                                setEditandoSubcategoria(prev => {
                                  if (!prev) return null;
                                  const newCategorias = checked
                                    ? [...prev.categorias, categoria.id]
                                    : prev.categorias.filter(id => id !== categoria.id);
                                  return { ...prev, categorias: newCategorias };
                                });
                              }}
                            />
                            <label
                              htmlFor={`cat-${categoria.id}`}
                              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                            >
                              {categoria.nome}
                            </label>
                          </div>
                        );
                      })}
                      {obterCategoriasUnicas().length === 0 && (
                        <p className="text-sm text-muted-foreground">Nenhuma categoria disponível. Crie categorias primeiro.</p>
                      )}
                    </div>
                  </div>
                  <Button onClick={handleEditarSubcategoria} className="w-full">
                    Salvar Alterações
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Aba Tipos de Operação */}
          <TabsContent value="tipos-operacao" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Gerenciar Operações
                </CardTitle>
                <CardDescription>
                  Cadastre as operações para solicitações (compra, saída, quebra, etc)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="nomeTipoOperacao">Nome da Operação</Label>
                    <Input
                      id="nomeTipoOperacao"
                      value={novoTipoOperacao.nome}
                      onChange={(e) => setNovoTipoOperacao(prev => ({ ...prev, nome: e.target.value }))}
                      placeholder="Ex: Compra, Retirada"
                    />
                  </div>
                  <div>
                    <Label htmlFor="tipoOperacao">Tipo</Label>
                    <Select 
                      value={novoTipoOperacao.tipo} 
                      onValueChange={(value: 'entrada' | 'saida') => setNovoTipoOperacao(prev => ({ ...prev, tipo: value }))}
                    >
                      <SelectTrigger id="tipoOperacao">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="entrada">Entrada</SelectItem>
                        <SelectItem value="saida">Saída</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="descricaoTipoOperacao">Descrição</Label>
                    <Input
                      id="descricaoTipoOperacao"
                      value={novoTipoOperacao.descricao}
                      onChange={(e) => setNovoTipoOperacao(prev => ({ ...prev, descricao: e.target.value }))}
                      placeholder="Descrição da operação"
                    />
                  </div>
                </div>
                <Button onClick={handleCadastroTipoOperacao} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Operação
                </Button>
                
                <Separator />
                
                <div className="space-y-2">
                  <h4 className="font-medium">Operações Cadastradas</h4>
                  <div className="space-y-2">
                    {tiposOperacao.map((tipo) => (
                      <div key={tipo.id} className="flex items-center justify-between p-2 border rounded">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">{tipo.nome}</Badge>
                          <Badge variant={tipo.tipo === 'entrada' ? 'default' : 'outline'}>
                            {tipo.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                          </Badge>
                          {tipo.descricao && <span className="text-sm text-muted-foreground">{tipo.descricao}</span>}
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditandoTipoOperacao({
                              id: tipo.id,
                              nome: tipo.nome,
                              tipo: tipo.tipo,
                              descricao: tipo.descricao || ''
                            })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removerTipoOperacao(tipo.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Dialog de Edição */}
            <Dialog open={!!editandoTipoOperacao} onOpenChange={(open) => !open && setEditandoTipoOperacao(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Editar Operação</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="editNome">Nome da Operação</Label>
                    <Input
                      id="editNome"
                      value={editandoTipoOperacao?.nome || ''}
                      onChange={(e) => setEditandoTipoOperacao(prev => 
                        prev ? { ...prev, nome: e.target.value } : null
                      )}
                      placeholder="Ex: Compra, Retirada"
                    />
                  </div>
                  <div>
                    <Label htmlFor="editTipo">Tipo</Label>
                    <Select 
                      value={editandoTipoOperacao?.tipo || 'saida'} 
                      onValueChange={(value: 'entrada' | 'saida') => 
                        setEditandoTipoOperacao(prev => 
                          prev ? { ...prev, tipo: value } : null
                        )
                      }
                    >
                      <SelectTrigger id="editTipo">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="entrada">Entrada</SelectItem>
                        <SelectItem value="saida">Saída</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="editDescricao">Descrição</Label>
                    <Input
                      id="editDescricao"
                      value={editandoTipoOperacao?.descricao || ''}
                      onChange={(e) => setEditandoTipoOperacao(prev => 
                        prev ? { ...prev, descricao: e.target.value } : null
                      )}
                      placeholder="Descrição da operação"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setEditandoTipoOperacao(null)}>
                      Cancelar
                    </Button>
                    <Button onClick={handleEditarTipoOperacao}>
                      Salvar Alterações
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Aba Importação */}
          <TabsContent value="importacao" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5" />
                  Importação e Exportação de Dados
                </CardTitle>
                <CardDescription>
                  Importe dados de planilhas Excel ou exporte dados do sistema
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Button onClick={handleExportarDados} variant="outline" className="h-12">
                    <Download className="h-5 w-5 mr-2" />
                    <div className="text-left">
                      <div className="font-medium">Exportar Dados</div>
                      <div className="text-xs text-muted-foreground">Baixar backup completo</div>
                    </div>
                  </Button>
                  <Button onClick={handleImportarDados} variant="outline" className="h-12">
                    <Upload className="h-5 w-5 mr-2" />
                    <div className="text-left">
                      <div className="font-medium">Importar Dados</div>
                      <div className="text-xs text-muted-foreground">Carregar arquivo de backup</div>
                    </div>
                  </Button>
                </div>
                
                <Separator />
                
                <GuiaImportacaoExcel />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Aba Logo */}
          <TabsContent value="logo" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5" />
                  Logo do Sistema
                </CardTitle>
                <CardDescription>
                  Faça upload do logo da sua empresa
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Preview do logo atual */}
                {logoUrl && (
                  <div className="space-y-2">
                    <Label>Logo Atual</Label>
                    <div className="border rounded-lg p-4 flex items-center justify-center bg-muted">
                      <img 
                        src={logoUrl} 
                        alt="Logo do sistema" 
                        className="max-h-32 object-contain"
                      />
                    </div>
                  </div>
                )}

                {/* Upload de novo logo */}
                <div className="space-y-2">
                  <Label htmlFor="logoUpload">Selecionar novo logo</Label>
                  <Input
                    id="logoUpload"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setLogoFile(file);
                      }
                    }}
                  />
                  {logoFile && (
                    <p className="text-sm text-muted-foreground">
                      Arquivo selecionado: {logoFile.name}
                    </p>
                  )}
                </div>

                <Button 
                  onClick={handleUploadLogo} 
                  disabled={!logoFile || uploadingLogo}
                  className="w-full"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {uploadingLogo ? 'Enviando...' : 'Fazer Upload'}
                </Button>

                <div className="text-sm text-muted-foreground">
                  <p>Formatos aceitos: JPG, PNG, SVG</p>
                  <p>Tamanho máximo recomendado: 2MB</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Aba Tema */}
          <TabsContent value="tema" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-5 w-5" />
                  Configurações do Tema
                </CardTitle>
                <CardDescription>
                  Altere a aparência do sistema
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="tema-light">Tema Claro</Label>
                  <Switch
                    id="tema-light"
                    checked={configuracao.tema === 'light'}
                    onCheckedChange={() => handleTemaChange('light')}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="tema-dark">Tema Escuro</Label>
                  <Switch
                    id="tema-dark"
                    checked={configuracao.tema === 'dark'}
                    onCheckedChange={() => handleTemaChange('dark')}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Aba Auditoria */}
          <TabsContent value="auditoria" className="space-y-4">
            <Card className="border-destructive/20 bg-destructive/5 mb-4">
              <CardHeader>
                <CardTitle className="text-destructive flex items-center gap-2">
                  <Wrench className="h-5 w-5" />
                  Manutenção de Dados
                </CardTitle>
                <CardDescription>
                  Ferramentas para correção e ajustes no banco de dados.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-medium leading-none">Corrigir Acertos Antigos</p>
                      <p className="text-sm text-muted-foreground">Localiza todas as saídas sem destino e as classifica como "Saída para acerto", escondendo-as dos projetos.</p>
                    </div>
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        onClick={handleBuscarItensParaCorrigir}
                        disabled={buscandoItens}
                      >
                        {buscandoItens ? "Buscando..." : "Ver Itens Afetados"}
                      </Button>
                      <Button 
                        variant="destructive" 
                        onClick={handleCorrigirAcertosAntigos}
                        disabled={corrigindoAcertos || (itensParaCorrigir && itensParaCorrigir.length === 0)}
                      >
                        {corrigindoAcertos ? "Corrigindo..." : "Executar Correção"}
                      </Button>
                    </div>
                  </div>
                  
                  {itensFiltrados !== null && (
                    <div className="mt-4 border rounded-md p-4 bg-background">
                      
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4 pb-4 border-b">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Filtrar por:</span>
                          <Select value={filtroCategoria} onValueChange={setFiltroCategoria}>
                            <SelectTrigger className="w-[180px]">
                              <SelectValue placeholder="Categoria" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Todos">Todas as Categorias</SelectItem>
                              <SelectItem value="Ferramenta">Ferramentas</SelectItem>
                              <SelectItem value="Insumo">Insumos</SelectItem>
                              <SelectItem value="Outros">Outros</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        
                        <Button variant="outline" size="sm" onClick={handleImprimirLista} disabled={itensFiltrados.length === 0}>
                          <Printer className="h-4 w-4" />
                          Imprimir lista
                        </Button>
                      </div>

                      <div className="flex justify-between items-center mb-2">
                        <h4 className="font-medium">
                          {itensFiltrados.length} registros encontrados {filtroCategoria !== 'Todos' && `(${filtroCategoria})`}
                        </h4>
                        
                        <div className="flex items-center gap-2">
                          <Checkbox 
                            id="select-all" 
                            checked={itensFiltrados.length > 0 && itensFiltrados.every(item => itensSelecionados.has(item.id))}
                            onCheckedChange={handleToggleSelectAll}
                          />
                          <label htmlFor="select-all" className="text-sm cursor-pointer select-none font-medium">
                            Selecionar Todos Visíveis
                          </label>
                        </div>
                      </div>

                      {itensFiltrados.length > 0 ? (
                        <div className="max-h-[40vh] overflow-y-auto space-y-2 pr-2 mt-4">
                          {itensFiltrados.map(item => {
                            const tipoOp = tiposOperacao.find(t => t.id === item.tipo_operacao_id);
                            const isSelected = itensSelecionados.has(item.id);
                            
                            return (
                              <div key={item.id} className={`text-sm flex flex-col md:flex-row justify-between border-b pb-4 pt-2 gap-4 ${isSelected ? 'bg-primary/5 rounded-md px-2' : 'px-2'}`}>
                                <div className="flex gap-3">
                                  <div className="pt-1">
                                    <Checkbox 
                                      checked={isSelected} 
                                      onCheckedChange={(checked) => handleToggleSelectItem(item.id, checked as boolean)} 
                                    />
                                  </div>
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center gap-2">
                                      {item.item_snapshot?.codigoBarras && (
                                        <span className="bg-primary/10 text-primary px-2 py-0.5 rounded text-xs font-mono font-bold">
                                          CÓD: {item.item_snapshot.codigoBarras}
                                        </span>
                                      )}
                                      <span className="font-bold text-base text-foreground">
                                        {item.item_snapshot?.nome || 'Desconhecido'}
                                      </span>
                                    </div>
                                    
                                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                      <span className="flex items-center gap-1">
                                        🗓️ {new Date(item.created_at).toLocaleString('pt-BR')}
                                      </span>
                                      <span className="flex items-center gap-1 bg-secondary/50 px-2 py-0.5 rounded-md text-foreground">
                                        🏷️ Operação Original: <strong>{tipoOp ? tipoOp.nome : 'Nenhuma'}</strong>
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right flex flex-col justify-center items-end">
                                  <span className="font-bold text-destructive text-lg bg-destructive/10 px-3 py-1 rounded-md">
                                    {item.quantidade} UN (SAÍDA)
                                  </span>
                                  {item.observacoes && (
                                    <p className="text-xs text-muted-foreground mt-2 max-w-[250px] truncate" title={item.observacoes}>
                                      Obs: {item.observacoes}
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground py-4 text-center">Nenhum item encontrado para esta categoria.</p>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Log de Auditoria
                </CardTitle>
                <CardDescription>
                  Histórico de ações importantes realizadas no sistema
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AuditLogViewer />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
    </>
  );

  if (modoPagina) {
    return (
      <section className="space-y-5" aria-labelledby="configuracoes-title">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Administração</p>
          <h2 id="configuracoes-title" className="text-2xl font-semibold tracking-tight">Configurações do Sistema</h2>
          <p className="text-sm text-muted-foreground">Cadastros, permissões, parâmetros e manutenção do almoxarifado.</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/30 p-3 sm:p-5">
          {conteudoConfiguracoes}
        </div>
      </section>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-10 px-4 text-sm sm:text-base">
          <Settings className="h-5 w-5 mr-2" />
          Configurações
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </span>
            Configurações do sistema
          </DialogTitle>
        </DialogHeader>
        {conteudoConfiguracoes}
      </DialogContent>
    </Dialog>
  );
};
