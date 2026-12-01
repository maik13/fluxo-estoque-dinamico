import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Edit, ReceiptText, Search, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { userEditSchema, type UserEditInput } from '@/schemas/validation';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { usePermissions } from '@/hooks/usePermissions';
import { PermissoesUsuarioDialog } from './PermissoesUsuarioDialog';

interface Profile {
  id: string;
  user_id: string;
  nome: string;
  email: string;
  tipo_usuario: string;
  ativo: boolean;
  created_at: string;
}

interface BoletoAcesso {
  visualizar: boolean;
  editar: boolean;
  vincular: boolean;
  pagar: boolean;
}

const acessoBoletosVazio: BoletoAcesso = {
  visualizar: false,
  editar: false,
  vincular: false,
  pagar: false,
};

export const UsuariosList = () => {
  const { userProfile, permissoesDinamicas, hasPermission } = usePermissions();
  const [usuarios, setUsuarios] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [editandoUsuario, setEditandoUsuario] = useState<Profile | null>(null);
  const [dialogAberto, setDialogAberto] = useState(false);
  const [usuarioPermissoes, setUsuarioPermissoes] = useState<Profile | null>(null);
  const [permissoesDialogAberto, setPermissoesDialogAberto] = useState(false);
  const [usuarioBoletos, setUsuarioBoletos] = useState<Profile | null>(null);
  const [boletosDialogAberto, setBoletosDialogAberto] = useState(false);
  const [acessoBoletos, setAcessoBoletos] = useState<BoletoAcesso>(acessoBoletosVazio);
  const [carregandoAcessoBoletos, setCarregandoAcessoBoletos] = useState(false);
  const [salvandoAcessoBoletos, setSalvandoAcessoBoletos] = useState(false);
  const [perfisAcesso, setPerfisAcesso] = useState<{ tipo_usuario: string }[]>([]);
  const { toast } = useToast();

  const isAdmin = userProfile?.tipo_usuario === 'administrador';
  const podeVisualizarUsuarios =
    isAdmin ||
    hasPermission('administracao.usuarios.visualizar') ||
    permissoesDinamicas.pode_gerenciar_usuarios;
  const podeEditarUsuarios =
    isAdmin ||
    hasPermission('administracao.usuarios.editar') ||
    permissoesDinamicas.pode_gerenciar_usuarios;
  const podeAtivarUsuarios =
    isAdmin ||
    hasPermission('administracao.usuarios.ativar') ||
    permissoesDinamicas.pode_gerenciar_usuarios;
  const podeGerenciarPermissoes =
    isAdmin || hasPermission('administracao.permissoes.gerenciar') || permissoesDinamicas.pode_gerenciar_usuarios;

  const form = useForm<UserEditInput>({
    resolver: zodResolver(userEditSchema),
    defaultValues: {
      nome: '',
      email: '',
      tipo_usuario: 'estoquista',
    },
  });

  useEffect(() => {
    if (podeVisualizarUsuarios) {
      void carregarUsuarios();
      void carregarPerfisAcesso();
    } else {
      setLoading(false);
    }

    const atualizar = () => {
      if (podeVisualizarUsuarios) {
        void carregarUsuarios();
        void carregarPerfisAcesso();
      }
    };

    window.addEventListener('usuarios-atualizados', atualizar);

    const channel = supabase
      .channel('usuarios-lista')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, atualizar)
      .subscribe();

    return () => {
      window.removeEventListener('usuarios-atualizados', atualizar);
      void supabase.removeChannel(channel);
    };
  }, [podeVisualizarUsuarios]);

  const carregarPerfisAcesso = async () => {
    const { data, error } = await (supabase as any)
      .from('permissoes_tipo_usuario')
      .select('tipo_usuario')
      .order('tipo_usuario');
    if (!error) setPerfisAcesso(data ?? []);
  };

  const carregarUsuarios = async () => {
    if (!podeVisualizarUsuarios) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, user_id, nome, email, tipo_usuario, ativo, created_at')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUsuarios((data ?? []) as Profile[]);
    } catch (error) {
      console.error('Erro ao carregar usuários:', error);
      toast({
        title: 'Erro ao carregar usuários',
        description: 'Não foi possível carregar a lista de usuários.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const abrirDialogEdicao = (usuario: Profile) => {
    if (!podeEditarUsuarios) {
      toast({
        title: 'Acesso negado',
        description: 'Você não pode editar usuários.',
        variant: 'destructive',
      });
      return;
    }

    setEditandoUsuario(usuario);
    form.reset({
      nome: usuario.nome,
      email: usuario.email,
      tipo_usuario: usuario.tipo_usuario as UserEditInput['tipo_usuario'],
    });
    setDialogAberto(true);
  };

  const abrirPermissoes = (usuario: Profile) => {
    if (!podeGerenciarPermissoes) {
      toast({
        title: 'Acesso negado',
        description: 'Você não pode alterar permissões individuais.',
        variant: 'destructive',
      });
      return;
    }

    setUsuarioPermissoes(usuario);
    setPermissoesDialogAberto(true);
  };

  const abrirAcessoBoletos = async (usuario: Profile) => {
    if (!podeGerenciarPermissoes) {
      toast({
        title: 'Acesso negado',
        description: 'Você não pode alterar os acessos de boletos.',
        variant: 'destructive',
      });
      return;
    }

    setUsuarioBoletos(usuario);
    setAcessoBoletos(acessoBoletosVazio);
    setBoletosDialogAberto(true);
    setCarregandoAcessoBoletos(true);

    try {
      const { data, error } = await (supabase as any).rpc('boletos_obter_acesso', {
        p_user_id: usuario.user_id,
      });
      if (error) throw error;

      const registro = Array.isArray(data) ? data[0] : data;
      setAcessoBoletos({
        visualizar: Boolean(registro?.visualizar),
        editar: Boolean(registro?.editar),
        vincular: Boolean(registro?.vincular),
        pagar: Boolean(registro?.pagar),
      });
    } catch (error) {
      console.error('Erro ao carregar acesso de boletos:', error);
      toast({
        title: 'Não foi possível carregar o acesso de boletos',
        description: 'Tente novamente em alguns instantes.',
        variant: 'destructive',
      });
    } finally {
      setCarregandoAcessoBoletos(false);
    }
  };

  const salvarAcessoBoletos = async () => {
    if (!usuarioBoletos) return;

    setSalvandoAcessoBoletos(true);
    try {
      const { error } = await (supabase as any).rpc('boletos_salvar_acesso', {
        p_user_id: usuarioBoletos.user_id,
        p_visualizar: acessoBoletos.visualizar,
        p_editar: acessoBoletos.visualizar && acessoBoletos.editar,
        p_vincular: acessoBoletos.visualizar && acessoBoletos.vincular,
        p_pagar: acessoBoletos.visualizar && acessoBoletos.pagar,
      });
      if (error) throw error;

      toast({
        title: 'Acesso aos boletos atualizado',
        description: `${usuarioBoletos.nome} recebeu as permissões definidas.`,
      });
      setBoletosDialogAberto(false);
      setUsuarioBoletos(null);
    } catch (error) {
      console.error('Erro ao salvar acesso de boletos:', error);
      toast({
        title: 'Não foi possível salvar o acesso',
        description: typeof (error as any)?.message === 'string' ? (error as any).message : 'Tente novamente.',
        variant: 'destructive',
      });
    } finally {
      setSalvandoAcessoBoletos(false);
    }
  };

  const fecharDialog = () => {
    setDialogAberto(false);
    setEditandoUsuario(null);
    form.reset();
  };

  const salvarEdicao = async (data: UserEditInput) => {
    if (!editandoUsuario || !podeEditarUsuarios) return;

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          nome: data.nome,
          email: data.email,
          tipo_usuario: data.tipo_usuario,
        })
        .eq('id', editandoUsuario.id);

      if (error) throw error;

      await carregarUsuarios();

      toast({
        title: 'Usuário atualizado!',
        description: 'As informações do usuário foram atualizadas com sucesso.',
      });
      fecharDialog();
    } catch (error) {
      console.error('Erro ao atualizar usuário:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível atualizar o usuário.',
        variant: 'destructive',
      });
    }
  };

  const toggleUsuarioStatus = async (userId: string, novoStatus: boolean) => {
    if (!podeAtivarUsuarios) {
      toast({
        title: 'Acesso negado',
        description: 'Você não pode ativar ou desativar usuários.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ ativo: novoStatus })
        .eq('id', userId);

      if (error) throw error;

      await carregarUsuarios();

      toast({
        title: 'Status atualizado!',
        description: `Usuário ${novoStatus ? 'ativado' : 'desativado'} com sucesso.`,
      });
    } catch (error) {
      console.error('Erro ao atualizar status:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível atualizar o status do usuário.',
        variant: 'destructive',
      });
    }
  };

  const usuariosFiltrados = usuarios.filter((usuario) => {
    const termo = searchTerm.toLocaleLowerCase('pt-BR');
    return (
      usuario.nome.toLocaleLowerCase('pt-BR').includes(termo) ||
      usuario.email.toLocaleLowerCase('pt-BR').includes(termo) ||
      usuario.tipo_usuario.toLocaleLowerCase('pt-BR').includes(termo)
    );
  });

  const getTipoUsuarioBadge = (tipo: string) => {
    const cores = {
      administrador: 'destructive',
      gestor: 'default',
      engenharia: 'secondary',
      mestre: 'outline',
      estoquista: 'secondary',
    };
    return cores[tipo as keyof typeof cores] || 'secondary';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-muted-foreground">Carregando usuários...</p>
        </div>
      </div>
    );
  }

  if (!podeVisualizarUsuarios) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-destructive/20 bg-destructive/5 p-12">
        <div className="space-y-3 text-center">
          <UserX className="mx-auto h-12 w-12 text-destructive opacity-50" />
          <h3 className="text-lg font-semibold text-destructive">Acesso Negado</h3>
          <p className="max-w-xs text-sm text-muted-foreground">
            Você não tem permissão para visualizar a lista de usuários do sistema.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Pesquisar usuários por nome, email ou tipo..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          className="pl-10"
        />
      </div>

      <div className="mb-4 grid grid-cols-3 gap-4">
        <div className="rounded-lg border bg-card p-3">
          <div className="text-sm text-muted-foreground">Total</div>
          <div className="text-2xl font-bold">{usuarios.length}</div>
        </div>
        <div className="rounded-lg border bg-card p-3">
          <div className="text-sm text-muted-foreground">Ativos</div>
          <div className="text-2xl font-bold text-green-600">
            {usuarios.filter((usuario) => usuario.ativo).length}
          </div>
        </div>
        <div className="rounded-lg border bg-card p-3">
          <div className="text-sm text-muted-foreground">Inativos</div>
          <div className="text-2xl font-bold text-red-600">
            {usuarios.filter((usuario) => !usuario.ativo).length}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-3 text-left font-medium text-muted-foreground">Nome</th>
              <th className="px-3 py-3 text-left font-medium text-muted-foreground">Email</th>
              <th className="px-3 py-3 text-left font-medium text-muted-foreground">Tipo</th>
              <th className="px-3 py-3 text-left font-medium text-muted-foreground">Status</th>
              <th className="px-3 py-3 text-left font-medium text-muted-foreground">Cadastrado em</th>
              <th className="px-3 py-3 text-right font-medium text-muted-foreground">Ações</th>
            </tr>
          </thead>
          <tbody>
            {usuariosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-muted-foreground">
                  {searchTerm
                    ? 'Nenhum usuário encontrado com os critérios de pesquisa.'
                    : 'Nenhum usuário cadastrado.'}
                </td>
              </tr>
            ) : (
              usuariosFiltrados.map((usuario) => (
                <tr key={usuario.id} className="border-b transition-colors hover:bg-muted/50">
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium">{usuario.nome}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{usuario.email}</td>
                  <td className="px-3 py-2.5">
                    <Badge variant={getTipoUsuarioBadge(usuario.tipo_usuario) as any} className="text-xs">
                      {usuario.tipo_usuario}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant={usuario.ativo ? 'default' : 'secondary'} className="text-xs">
                      {usuario.ativo ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {new Date(usuario.created_at).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex justify-end gap-1">
                      {podeGerenciarPermissoes && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void abrirAcessoBoletos(usuario)}
                          title="Configurar acesso à Gestão de Boletos"
                          aria-label={`Configurar acesso aos boletos de ${usuario.nome}`}
                        >
                          <ReceiptText className="h-4 w-4 text-emerald-600" />
                        </Button>
                      )}

                      {podeGerenciarPermissoes && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => abrirPermissoes(usuario)}
                          title="Configurar acessos deste usuário"
                          aria-label={`Configurar acessos de ${usuario.nome}`}
                        >
                          <ShieldCheck className="h-4 w-4 text-primary" />
                        </Button>
                      )}

                      {podeAtivarUsuarios && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void toggleUsuarioStatus(usuario.id, !usuario.ativo)}
                          title={usuario.ativo ? 'Desativar usuário' : 'Ativar usuário'}
                          aria-label={`${usuario.ativo ? 'Desativar' : 'Ativar'} ${usuario.nome}`}
                        >
                          {usuario.ativo ? (
                            <UserX className="h-4 w-4 text-red-600" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-green-600" />
                          )}
                        </Button>
                      )}

                      {podeEditarUsuarios && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => abrirDialogEdicao(usuario)}
                          title="Editar usuário"
                          aria-label={`Editar ${usuario.nome}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Editar Usuário</DialogTitle>
            <DialogDescription>
              Altere as informações cadastrais e o perfil-base. Os acessos individuais são configurados pelo ícone de escudo na lista.
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(salvarEdicao)} className="grid gap-4 py-4">
              <FormField
                control={form.control}
                name="nome"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome</FormLabel>
                    <FormControl>
                      <Input placeholder="Nome completo" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="email@exemplo.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="tipo_usuario"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Perfil-base</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o perfil-base" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {perfisAcesso.map((perfil) => (
                          <SelectItem key={perfil.tipo_usuario} value={perfil.tipo_usuario}>
                            {perfil.tipo_usuario.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={fecharDialog}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {usuarioPermissoes && (
        <PermissoesUsuarioDialog
          open={permissoesDialogAberto}
          onOpenChange={(open) => {
            setPermissoesDialogAberto(open);
            if (!open) setUsuarioPermissoes(null);
          }}
          userId={usuarioPermissoes.user_id}
          userName={usuarioPermissoes.nome}
          userType={usuarioPermissoes.tipo_usuario}
        />
      )}

      <Dialog
        open={boletosDialogAberto}
        onOpenChange={(open) => {
          setBoletosDialogAberto(open);
          if (!open) setUsuarioBoletos(null);
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ReceiptText className="h-5 w-5 text-emerald-600" />
              Gestão de Boletos
            </DialogTitle>
            <DialogDescription>
              {usuarioBoletos ? `Defina o que ${usuarioBoletos.nome} poderá fazer no módulo.` : 'Defina os acessos do módulo.'}
            </DialogDescription>
          </DialogHeader>

          {carregandoAcessoBoletos ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Carregando permissões...</div>
          ) : (
            <div className="space-y-4 py-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-4">
                <Checkbox
                  checked={acessoBoletos.visualizar}
                  onCheckedChange={(checked) =>
                    setAcessoBoletos((atual) => ({
                      ...atual,
                      visualizar: checked === true,
                      editar: checked === true ? atual.editar : false,
                      vincular: checked === true ? atual.vincular : false,
                      pagar: checked === true ? atual.pagar : false,
                    }))
                  }
                />
                <span className="space-y-1">
                  <span className="block font-medium">Visualizar boletos e documentos</span>
                  <span className="block text-sm text-muted-foreground">Permite ver a lista, detalhes e os PDFs anexados.</span>
                </span>
              </label>

              <div className="space-y-3 border-l-2 pl-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    checked={acessoBoletos.editar}
                    disabled={!acessoBoletos.visualizar}
                    onCheckedChange={(checked) => setAcessoBoletos((atual) => ({ ...atual, editar: checked === true }))}
                  />
                  <span className="space-y-1">
                    <span className="block font-medium">Cadastrar, editar e anexar boleto</span>
                    <span className="block text-sm text-muted-foreground">Também permite usar a leitura assistida de PDF.</span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    checked={acessoBoletos.vincular}
                    disabled={!acessoBoletos.visualizar}
                    onCheckedChange={(checked) => setAcessoBoletos((atual) => ({ ...atual, vincular: checked === true }))}
                  />
                  <span className="space-y-1">
                    <span className="block font-medium">Vincular à integração financeira</span>
                    <span className="block text-sm text-muted-foreground">Libera a aba de integração financeira e seus vínculos.</span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    checked={acessoBoletos.pagar}
                    disabled={!acessoBoletos.visualizar}
                    onCheckedChange={(checked) => setAcessoBoletos((atual) => ({ ...atual, pagar: checked === true }))}
                  />
                  <span className="space-y-1">
                    <span className="block font-medium">Registrar pagamento</span>
                    <span className="block text-sm text-muted-foreground">Permite informar e confirmar o pagamento dos títulos.</span>
                  </span>
                </label>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setBoletosDialogAberto(false)} disabled={salvandoAcessoBoletos}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void salvarAcessoBoletos()} disabled={carregandoAcessoBoletos || salvandoAcessoBoletos}>
              {salvandoAcessoBoletos ? 'Salvando...' : 'Salvar acesso'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
