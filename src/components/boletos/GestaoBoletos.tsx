import { useCallback,useEffect,useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card,CardContent,CardHeader,CardTitle } from '@/components/ui/card';
import { Tabs,TabsList,TabsTrigger,TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { hojeSP,diasEntre,gerarParcelas,lerLinhaDigitavel } from './regras';
import { parseBoletoTexto } from '@/lib/boletoPdfParser';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BellRing, Settings2 } from 'lucide-react';
const db=supabase as any;
pdfjsLib.GlobalWorkerOptions.workerSrc=pdfWorkerUrl;

// Mantém as linhas do PDF/OCR. O parser usa os rótulos de cada linha para não
// confundir beneficiário, pagador e descrição quando o documento é escaneado.
const textoLegivel = (texto:string) => texto
 .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
 .replace(/\r\n?/g, '\n')
 .replace(/[^\S\r\n]+/g, ' ')
 .replace(/\n{3,}/g, '\n\n')
 .trim();

const textoPareceLegivel = (texto:string) => {
 const compacto=texto.replace(/\s/g,'');
 if(compacto.length<40)return false;
 const letras=(texto.match(/[A-Za-zÀ-ÿ]/g)||[]).length;
 const estranhos=(texto.match(/[^\w\sÀ-ÿ.,;:/()\-R$]/g)||[]).length;
 return letras>=16&&estranhos<=Math.max(4,compacto.length*.08);
};

const prepararImagemParaOcr=(contexto:CanvasRenderingContext2D,largura:number,altura:number)=>{
 const imagem=contexto.getImageData(0,0,largura,altura);
 const histograma=new Uint32Array(256);
 let somaTotal=0;
 for(let indice=0;indice<imagem.data.length;indice+=4){
  const brilho=Math.round(imagem.data[indice]*.299+imagem.data[indice+1]*.587+imagem.data[indice+2]*.114);
  histograma[brilho]+=1;
  somaTotal+=brilho;
 }
 // Otsu calcula o corte a partir da imagem. Diferente de um valor fixo, ele
 // funciona tanto para PDFs brancos quanto para fotos amareladas de WhatsApp.
 const total=largura*altura;
 let somaFundo=0,pesoFundo=0,melhorVariacao=-1,limite=128;
 for(let tom=0;tom<256;tom+=1){
  pesoFundo+=histograma[tom];
  if(!pesoFundo)continue;
  const pesoFrente=total-pesoFundo;
  if(!pesoFrente)break;
  somaFundo+=tom*histograma[tom];
  const mediaFundo=somaFundo/pesoFundo;
  const mediaFrente=(somaTotal-somaFundo)/pesoFrente;
  const variacao=pesoFundo*pesoFrente*(mediaFundo-mediaFrente)**2;
  if(variacao>melhorVariacao){melhorVariacao=variacao;limite=tom}
 }
 for(let indice=0;indice<imagem.data.length;indice+=4){
  const brilho=imagem.data[indice]*.299+imagem.data[indice+1]*.587+imagem.data[indice+2]*.114;
  const tom=brilho>limite?255:0;
  imagem.data[indice]=tom;imagem.data[indice+1]=tom;imagem.data[indice+2]=tom;
 }
 contexto.putImageData(imagem,0,0);
};

const extrairTextoNativo = async (pdf:any) => {
 let texto='';
 for(let pagina=1;pagina<=Math.min(pdf.numPages,8);pagina+=1){
  const conteudo=await (await pdf.getPage(pagina)).getTextContent();
  const porLinha=new Map<number,{x:number;texto:string}[]>();
  conteudo.items.forEach((item:any)=>{
   const textoItem=textoLegivel(item.str||'');
   if(!textoItem)return;
   const y=Math.round((item.transform?.[5]||0)/2)*2;
   const linha=porLinha.get(y)||[];
   linha.push({x:item.transform?.[4]||0,texto:textoItem});
   porLinha.set(y,linha);
  });
  texto+='\n'+[...porLinha.entries()].sort(([a],[b])=>b-a).map(([,itens])=>itens.sort((a,b)=>a.x-b.x).map(item=>item.texto).join(' ')).join('\n');
 }
 return textoLegivel(texto);
};

const extrairTextoPorOcr = async (pdf:any) => {
 const worker=await createWorker('por+eng');
 try{
  await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'} as any);
  const paginas:string[]=[];
  for(let paginaNumero=1;paginaNumero<=Math.min(pdf.numPages,2);paginaNumero+=1){
   const pagina=await pdf.getPage(paginaNumero);
   const viewportBase=pagina.getViewport({scale:1});
   const escala=Math.min(3.5,3200/Math.max(viewportBase.width,1));
   const viewport=pagina.getViewport({scale:escala});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);
   canvas.height=Math.ceil(viewport.height);
   const contexto=canvas.getContext('2d',{alpha:false});
   if(!contexto)throw new Error('Não foi possível preparar o PDF para OCR.');
   contexto.imageSmoothingEnabled=false;
   contexto.fillStyle='#fff';
   contexto.fillRect(0,0,canvas.width,canvas.height);
   await pagina.render({canvasContext:contexto,viewport}).promise;
   prepararImagemParaOcr(contexto,canvas.width,canvas.height);
   const resultado=await worker.recognize(canvas.toDataURL('image/png'));
   const texto=textoLegivel(resultado.data.text||'');
   if(texto)paginas.push(texto);
   pagina.cleanup();
  }
  const texto=paginas.join('\n\n').trim();
  if(!texto)throw new Error('O OCR não identificou texto legível neste PDF.');
  return texto;
 }finally{await worker.terminate()}
};
export function useAcessoBoletos(logado:boolean,admin:boolean){
 const [permitido,setPermitido]=useState(false);
 useEffect(()=>{let vivo=true;setPermitido(false);if(logado)void db.rpc('boletos_permite',{p_acao:'ver'}).then(({data,error}:any)=>{if(vivo)setPermitido(!error&&data===true)});return()=>{vivo=false}},[logado,admin]);
 return logado&&(admin||permitido);
}
type Boleto={id:string;fornecedor:string;descricao:string;empresa:string;valor:number;vencimento:string;vencimento_original:string;data_programada:string|null;data_pagamento:string|null;valor_pago:number|null;cancelado_em:string|null;linha_digitavel:string|null;pagina54_id:string|null;estado_integracao:string;situacao_planilha:string|null;data_planilha:string|null;valor_planilha:number|null;sync_em:string|null;parcela:number;parcelas:number;centro_custo:string|null;categoria:string|null};
type Candidato={id:string;integracao_id:string;descricao:string;valor:number;data_prevista:string|null;situacao:string|null};
type DocumentoCentral={id:string;boleto_id:string;tipo:string;nome_original:string;caminho_storage:string;created_at:string;boletos_compromissos?:{fornecedor:string;descricao:string;vencimento:string}|null};
type ConfigAlerta={alertas_ativos:boolean;dias_alerta:number;pode_configurar:boolean};
const money=(v:number)=>Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dataBr=(v:string|null)=>v?v.slice(0,10).split('-').reverse().join('/'):'—';
const pago=(b:Boleto)=>Boolean(b.data_pagamento)||b.estado_integracao==='pago_planilha';
const aberto=(b:Boleto)=>!pago(b)&&!b.cancelado_em;
const status=(b:Boleto & {situacao_financeira?:string})=>b.cancelado_em?'Cancelado':b.situacao_financeira==='parcialmente_pago'?'Parcialmente pago':b.situacao_financeira==='pago'||b.estado_integracao==='pago_planilha'?'Pago — Página 54':b.estado_integracao==='revisar'?'Revisar integração':b.data_pagamento?'Pago manualmente':b.vencimento<hojeSP()?'Vencido':b.vencimento===hojeSP()?'Vence hoje':b.data_programada?'Programado':'A vencer';
const initial={fornecedor:'',documento:'',descricao:'',empresa:'',categoria:'',centro_custo:'',forma:'boleto',valor:'',vencimento:'',linha:'',observacoes:'',n:'1',intervalo:'30'};
const categoriasBoleto=['APORTE','ATIVOS FINANCEIROS','CUSTO','DESPESAS','IMPOSTO','MOVIMENTAÇÃO FINANCEIRA','PASSIVO CIRC.','PASSIVO FINANCEIROS','RECEITA','TRANSFERENCIA'] as const;
export function GestaoBoletos({abrirAlertasToken=0}:{abrirAlertasToken?:number}){
 const [rows,setRows]=useState<Boleto[]>([]),[erro,setErro]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[tab,setTab]=useState('visao');
 const [perms,setPerms]=useState({editar:false,vincular:false,pagar:false});
 const [configAlerta,setConfigAlerta]=useState<ConfigAlerta>({alertas_ativos:true,dias_alerta:7,pode_configurar:false});
 const [form,setForm]=useState(initial),[busca,setBusca]=useState(''),[filtro,setFiltro]=useState('todos'),[mes,setMes]=useState(hojeSP().slice(0,7)),[selected,setSelected]=useState<string|null>(null);
 const [candidatos,setCandidatos]=useState<Candidato[]>([]),[termo,setTermo]=useState(''),[docs,setDocs]=useState<any[]>([]),[historico,setHistorico]=useState<any[]>([]),[documentos,setDocumentos]=useState<DocumentoCentral[]>([]);
 const [acao,setAcao]=useState('programar'),[dataAcao,setDataAcao]=useState(''),[motivo,setMotivo]=useState(''),[valorAcao,setValorAcao]=useState('');
 const [tipoDoc,setTipoDoc]=useState('boleto');
 const [modoCadastro,setModoCadastro]=useState<'manual'|'leitura'>('manual'),[leituraPdf,setLeituraPdf]=useState<{arquivo:string;faltando:string[];ocr:boolean}|null>(null);
 const recarregar=useCallback(async()=>{const {data,error}=await db.rpc('boletos_listar');if(error){setErro(error.message);setLoading(false);return}setRows(data||[]);setErro('');setLoading(false)},[]);
 const carregarConfigAlertas=useCallback(async()=>{const {data,error}=await db.rpc('boletos_obter_configuracao_alertas');const item=Array.isArray(data)?data[0]:data;if(!error&&item)setConfigAlerta(item as ConfigAlerta)},[]);
 useEffect(()=>{void recarregar();void Promise.all(['editar','vincular','pagar'].map(p=>db.rpc('boletos_permite',{p_acao:p}))).then(([a,b,c])=>setPerms({editar:a.data===true,vincular:b.data===true,pagar:c.data===true}));const timer=window.setInterval(()=>void recarregar(),30000);return()=>window.clearInterval(timer)},[recarregar]);
 useEffect(()=>{void carregarConfigAlertas()},[carregarConfigAlertas]);
 useEffect(()=>{if(abrirAlertasToken>0){setFiltro('alertas');setTab('abertos')}},[abrirAlertasToken]);
 const atual=rows.find(b=>b.id===selected);
 const atualizarDocs=useCallback(async(id:string)=>{const {data,error}=await supabase.storage.from('boletos-privados').list(id,{limit:100});if(error)toast.error(error.message);setDocs(data||[])},[]);
 const carregarDocumentos=useCallback(async()=>{const {data,error}=await db.from('boletos_documentos').select('id,boleto_id,tipo,nome_original,caminho_storage,created_at,boletos_compromissos(fornecedor,descricao,vencimento)').order('created_at',{ascending:false}).limit(100);if(error){if(error.code!=='42P01')toast.error('Não foi possível carregar os documentos');return}setDocumentos((data||[]) as DocumentoCentral[])},[]);
 useEffect(()=>{void carregarDocumentos()},[carregarDocumentos]);
 useEffect(()=>{setDocs([]);setHistorico([]);setCandidatos([]);if(selected){void atualizarDocs(selected);void db.from('boletos_auditoria').select('id,criado_em,antes,depois').eq('boleto_id',selected).order('criado_em',{ascending:false}).limit(50).then(({data}:any)=>setHistorico(data||[]))}},[selected,atualizarDocs]);
 const executar=async(fn:()=>Promise<void>)=>{setBusy(true);try{await fn();await recarregar()}catch(e:any){toast.error(e?.message||'Falha na operação')}finally{setBusy(false)}};
 const salvarConfigAlertas=async()=>{setBusy(true);try{const {error}=await db.rpc('boletos_salvar_configuracao_alertas',{p_alertas_ativos:configAlerta.alertas_ativos,p_dias_alerta:Number(configAlerta.dias_alerta)});if(error)throw error;await carregarConfigAlertas();toast.success('Configuração de alertas salva')}catch(e:any){toast.error(e?.message||'Não foi possível salvar a configuração')}finally{setBusy(false)}};
 const set=(k:keyof typeof initial,v:string)=>setForm(f=>({...f,[k]:v}));
 const salvar=()=>executar(async()=>{if(!form.fornecedor.trim()||!form.empresa.trim()||!form.descricao.trim())throw new Error('Preencha fornecedor, empresa e descrição');const ps=gerarParcelas(Number(form.valor),Number(form.n),form.vencimento,Number(form.intervalo));let linha:string|null=null;if(form.linha){if(ps.length!==1)throw new Error('Uma linha digitável por parcela');linha=lerLinhaDigitavel(form.linha).linha}const grupo=crypto.randomUUID();const {error}=await db.from('boletos_compromissos').insert(ps.map(p=>({...p,vencimento_original:p.vencimento,grupo,fornecedor:form.fornecedor.trim(),documento:form.documento||null,descricao:form.descricao.trim(),empresa:form.empresa.trim(),categoria:form.categoria||null,centro_custo:form.centro_custo||null,forma:form.forma,linha_digitavel:linha,observacoes:form.observacoes||null})));if(error)throw error;setForm(initial);setTab('abertos');toast.success('Compromisso cadastrado')});
 const ler=()=>{try{const r=lerLinhaDigitavel(form.linha);set('linha',r.linha);if(r.valor)set('valor',String(r.valor));toast.info(r.datas.length>1?'Fator de vencimento ambíguo: '+r.datas.map(dataBr).join(' ou ')+'. Confirme no documento.':r.datas.length?'Vencimento codificado: '+dataBr(r.datas[0])+'. Confirme no documento.':'O código não contém vencimento.')}catch(e:any){toast.error(e.message)}};
 const lerPdf=async(files:FileList|null)=>{const arquivo=files?.[0];if(!arquivo)return;if(arquivo.type!=='application/pdf'||arquivo.size>10485760){toast.error('Selecione um PDF de até 10 MB');return}setBusy(true);try{const pdf=await pdfjsLib.getDocument({data:await arquivo.arrayBuffer()}).promise;let texto=await extrairTextoNativo(pdf);let lido=parseBoletoTexto(texto);let ocr=false;const dadosMinimos=Boolean(lido.valor&&lido.vencimento&&(lido.fornecedor||lido.pagador));if(!textoPareceLegivel(texto)||!dadosMinimos){toast.info('Este PDF não possui texto legível. Fazendo a leitura por OCR...');texto=await extrairTextoPorOcr(pdf);lido=parseBoletoTexto(texto);ocr=true}setForm(f=>{const fornecedor=lido.fornecedor||f.fornecedor;return {...f,fornecedor,documento:lido.documento||f.documento,empresa:lido.pagador||f.empresa,valor:lido.valor?String(lido.valor):f.valor,vencimento:lido.vencimento||f.vencimento,linha:lido.linha_digitavel?.linha||f.linha,descricao:lido.descricao||lido.numero_documento?lido.descricao||`Boleto ${lido.numero_documento}`:f.descricao||`Boleto — ${fornecedor||'sem número do documento'}`}});setLeituraPdf({arquivo:arquivo.name,faltando:lido.camposNaoIdentificados,ocr});toast.success(ocr?'Leitura por OCR concluída. Confira os campos antes de cadastrar.':'Leitura concluída. Confira os campos antes de cadastrar.')}catch(error:any){console.error('Falha na leitura do PDF de boleto:',error);toast.error(error?.message||'Não foi possível ler este PDF. Use o cadastro manual ou tente outro arquivo.')}finally{setBusy(false)}};
 const pesquisar=()=>executar(async()=>{const {data,error}=await db.rpc('boletos_candidatos',{p_busca:termo});if(error)throw error;setCandidatos(data||[])});
 const vincular=(c:Candidato)=>{if(!atual||!window.confirm('Confirma o vínculo entre '+atual.fornecedor+' e '+c.descricao+'? Confira valor, vencimento e parcela.'))return;void executar(async()=>{const {error}=await db.rpc('boletos_vincular',{p_boleto:atual.id,p_lancamento:c.id});if(error)throw error;setCandidatos([]);toast.success('Vínculo registrado')})};
 const registrar=()=>{if(!atual||!window.confirm('Confirma a ação '+acao+' para este compromisso?'))return;void executar(async()=>{const {error}=await db.rpc('boletos_acao',{p_id:atual.id,p_acao:acao,p_data:dataAcao||null,p_valor:acao==='pagar'?Number(valorAcao):null,p_motivo:motivo||null});if(error)throw error;toast.success(acao==='pagar'?'Baixa registrada':acao==='cancelar'?'Boleto cancelado/inativado':'Ação registrada');setMotivo('');setAcao('')})};
 const excluir=()=>{if(!atual||!window.confirm('Excluir definitivamente este boleto? Esta ação remove o cadastro e os documentos anexados e não pode ser desfeita.'))return;void executar(async()=>{const caminhos=docs.map(documento=>atual.id+'/'+documento.name);if(caminhos.length){const {error:erroStorage}=await supabase.storage.from('boletos-privados').remove(caminhos);if(erroStorage)throw erroStorage}const {error}=await db.rpc('boletos_excluir',{p_id:atual.id});if(error)throw error;setSelected(null);setDocs([]);toast.success('Boleto excluído definitivamente')})};
 const anexar=(files:FileList|null)=>{if(!files||!atual)return;void executar(async()=>{for(const f of Array.from(files)){if(!['application/pdf','image/png','image/jpeg'].includes(f.type)||f.size>10485760)throw new Error('Use PDF, PNG ou JPG de até 10 MB');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');const ext=f.type==='application/pdf'?'pdf':f.type==='image/png'?'png':'jpg';const caminho=atual.id+'/'+tipoDoc+'-'+hash+'.'+ext;const {error}=await supabase.storage.from('boletos-privados').upload(caminho,f,{upsert:false,contentType:f.type});if(error)throw error;const {error:registroErro}=await db.rpc('boletos_registrar_documento',{p_boleto:atual.id,p_tipo:tipoDoc,p_caminho:caminho,p_nome:f.name,p_mime:f.type,p_tamanho:f.size,p_sha256:hash});if(registroErro)throw registroErro}await atualizarDocs(atual.id);toast.success('Documentos anexados')})};
 const baixar=async(name:string)=>{if(!atual)return;const {data,error}=await supabase.storage.from('boletos-privados').createSignedUrl(atual.id+'/'+name,60);if(error)toast.error(error.message);else window.open(data.signedUrl,'_blank','noopener,noreferrer')};
 const baixarDocumento=async(caminho:string)=>{const {data,error}=await supabase.storage.from('boletos-privados').createSignedUrl(caminho,60);if(error)toast.error(error.message);else window.open(data.signedUrl,'_blank','noopener,noreferrer')};
 const abertos=rows.filter(aberto),total=(rs:Boleto[])=>rs.reduce((s,b)=>s+Number(b.valor),0),hoje=hojeSP(),d=(b:Boleto)=>diasEntre(b.vencimento,hoje);
 const boletosAtenção=abertos.filter(b=>d(b)>=0&&d(b)<=configAlerta.dias_alerta);
 const vencimentosProximos=Array.from({length:30},(_,indice)=>{const data=new Date(`${hoje}T00:00:00Z`);data.setUTCDate(data.getUTCDate()+indice);const dia=data.toISOString().slice(0,10);return {dia:dataBr(dia).slice(0,5),valor:total(abertos.filter(b=>b.vencimento===dia))}}).filter((item,indice)=>item.valor>0||indice===0);
 const valoresPorCategoria=Object.entries(abertos.reduce<Record<string,number>>((acumulado,boleto)=>{const categoria=boleto.categoria?.trim()||'Sem categoria';acumulado[categoria]=(acumulado[categoria]||0)+Number(boleto.valor);return acumulado},{})).map(([categoria,valor])=>({categoria,valor})).sort((a,b)=>b.valor-a.valor).slice(0,8);
 const valoresPorSituacao=[{nome:'Em aberto',valor:total(abertos),cor:'hsl(var(--primary))'},{nome:'Pagos',valor:total(rows.filter(pago)),cor:'hsl(var(--accent))'},{nome:'Cancelados',valor:total(rows.filter(b=>Boolean(b.cancelado_em))),cor:'hsl(var(--destructive))'}].filter(item=>item.valor>0);
 const filtrar=(rs:Boleto[])=>rs.filter(b=>(b.fornecedor+' '+b.descricao+' '+b.empresa+' '+(b.centro_custo||'')).toLowerCase().includes(busca.toLowerCase())&&(filtro==='todos'||(filtro==='vencidos'&&d(b)<0)||(filtro==='hoje'&&d(b)===0)||(filtro==='7'&&d(b)>=0&&d(b)<=7)||(filtro==='alertas'&&d(b)>=0&&d(b)<=configAlerta.dias_alerta)||(filtro==='sem'&&!b.pagina54_id)||(filtro==='revisar'&&b.estado_integracao==='revisar')));
 const tabela=(rs:Boleto[])=><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th>Fornecedor / descrição</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th>Vínculo</th><th></th></tr></thead><tbody>{rs.map(b=><tr key={b.id} className="border-b"><td className="py-3 pr-2">{b.fornecedor}<div className="text-xs text-muted-foreground">{b.descricao} · {b.parcela}/{b.parcelas}</div></td><td>{dataBr(b.vencimento)}</td><td>{money(b.valor)}</td><td>{status(b)}</td><td>{b.pagina54_id?'Página 54':'Sem vínculo'}</td><td><Button variant="outline" size="sm" onClick={()=>{setSelected(b.id);setTermo(b.fornecedor);setValorAcao(String(b.valor));setDataAcao(hoje)}}>Detalhes</Button></td></tr>)}</tbody></table>{!rs.length&&<p className="p-4 text-muted-foreground">Nenhum compromisso.</p>}</div>;
 if(loading)return <p>Carregando Gestão de Boletos…</p>;
 if(erro)return <Card><CardHeader><CardTitle>Gestão de Boletos</CardTitle></CardHeader><CardContent><p>Não foi possível acessar o módulo. Verifique a migração e as permissões.</p><p className="text-sm text-muted-foreground">{erro}</p><Button onClick={()=>void recarregar()}>Tentar novamente</Button></CardContent></Card>;
 return <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-2xl font-bold">Gestão de Boletos</h2><p className="text-muted-foreground">Compromissos independentes de PN, RC e PC.</p></div><Button variant="outline" onClick={()=>void recarregar()}>Atualizar</Button></div>
 <Tabs value={tab} onValueChange={setTab}><TabsList className="h-auto flex-wrap justify-start">{[['visao','Visão geral'],['cadastro','Cadastrar boleto'],['abertos','Contas a pagar'],['calendario','Calendário'],['historico','Histórico'],['integracao','Integração financeira'],['configuracoes','Alertas']].filter(([v])=>(v!=='cadastro'||perms.editar)&&(v!=='integracao'||perms.vincular)).map(([v,l])=><TabsTrigger key={v} value={v}>{v==='configuracoes'&&<Settings2 className="mr-1 h-3.5 w-3.5"/>}{l}</TabsTrigger>)}</TabsList>
 <TabsContent value="visao"><>{configAlerta.alertas_ativos&&<Card className="mb-4 border-amber-500/30 bg-amber-500/5"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-300"><BellRing className="h-5 w-5"/></span><div><p className="font-semibold">{boletosAtenção.length===1?'1 boleto vence':'Boletos a vencer'} em até {configAlerta.dias_alerta} dias</p><p className="text-sm text-muted-foreground">{boletosAtenção.length} compromisso(s) · {money(total(boletosAtenção))}</p></div></div><Button type="button" variant="outline" onClick={()=>{setFiltro('alertas');setTab('abertos')}}>Ver contas a vencer</Button></CardContent></Card>}<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['Total em aberto',abertos],['Vencidos',abertos.filter(b=>d(b)<0)],['Hoje',abertos.filter(b=>d(b)===0)],...([7,15,30,60,90].map(n=>['Próximos '+n+' dias',abertos.filter(b=>d(b)>=0&&d(b)<=n)]))].map(([label,rs])=><Card key={String(label)}><CardHeader className="pb-2"><CardTitle className="text-sm">{String(label)}</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{money(total(rs as Boleto[]))}</CardContent></Card>)}</div><div className="mt-4 grid gap-4 xl:grid-cols-2"><Card><CardHeader><CardTitle>Vencimentos dos próximos 30 dias</CardTitle><p className="text-sm text-muted-foreground">Quanto sai em cada dia. Passe o cursor para ver o valor.</p></CardHeader><CardContent className="h-[300px]">{vencimentosProximos.length>1?<ResponsiveContainer width="100%" height="100%"><BarChart data={vencimentosProximos} margin={{left:-12,right:8}}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="dia" interval="preserveStartEnd"/><YAxis tickFormatter={(valor)=>`R$ ${Math.round(Number(valor)/1000)}k`}/><Tooltip formatter={(valor:number)=>money(Number(valor))} labelFormatter={(dia)=>`Vencimento: ${dia}`}/><Bar dataKey="valor" name="Valor" fill="hsl(var(--primary))" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>:<p className="pt-20 text-center text-sm text-muted-foreground">Não há vencimentos nos próximos 30 dias.</p>}</CardContent></Card><Card><CardHeader><CardTitle>Situação financeira</CardTitle><p className="text-sm text-muted-foreground">Distribuição do valor cadastrado no módulo.</p></CardHeader><CardContent className="h-[300px]">{valoresPorSituacao.length?<ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={valoresPorSituacao} dataKey="valor" nameKey="nome" innerRadius={62} outerRadius={98} paddingAngle={3}>{valoresPorSituacao.map(item=><Cell key={item.nome} fill={item.cor}/>)}</Pie><Tooltip formatter={(valor:number)=>money(Number(valor))}/><Legend/></PieChart></ResponsiveContainer>:<p className="pt-20 text-center text-sm text-muted-foreground">Ainda não há boletos para comparar.</p>}</CardContent></Card><Card className="xl:col-span-2"><CardHeader><CardTitle>Valor em aberto por categoria</CardTitle><p className="text-sm text-muted-foreground">Mostra onde estão concentrados os próximos pagamentos.</p></CardHeader><CardContent className="h-[320px]">{valoresPorCategoria.length?<ResponsiveContainer width="100%" height="100%"><BarChart data={valoresPorCategoria} layout="vertical" margin={{left:30,right:20}}><CartesianGrid strokeDasharray="3 3"/><XAxis type="number" tickFormatter={(valor)=>`R$ ${Math.round(Number(valor)/1000)}k`}/><YAxis type="category" dataKey="categoria" width={135}/><Tooltip formatter={(valor:number)=>money(Number(valor))}/><Bar dataKey="valor" name="Em aberto" fill="hsl(var(--accent))" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer>:<p className="pt-20 text-center text-sm text-muted-foreground">Classifique os boletos para acompanhar os valores por categoria.</p>}</CardContent></Card></div><div className="mt-4">{tabela(configAlerta.alertas_ativos?boletosAtenção:abertos.filter(b=>d(b)<=7))}</div></></TabsContent>
 <TabsContent value="cadastro"><Card><CardHeader><CardTitle>Novo compromisso</CardTitle></CardHeader><CardContent className="space-y-3"><div className="flex flex-wrap gap-2"><Button type="button" variant={modoCadastro==='manual'?'default':'outline'} onClick={()=>setModoCadastro('manual')}>Cadastrar manualmente</Button><Button type="button" variant={modoCadastro==='leitura'?'default':'outline'} onClick={()=>setModoCadastro('leitura')}>Ler boleto em PDF</Button></div>{modoCadastro==='leitura'&&<div className="rounded border p-3 space-y-2"><p className="text-sm">Envie o PDF para preencher o que for identificado. PDFs sem texto selecionável são lidos por OCR. Nada é salvo antes da sua conferência.</p><Input type="file" accept="application/pdf" disabled={busy} onChange={e=>void lerPdf(e.target.files)}/>{leituraPdf&&<p className="text-xs text-muted-foreground">Arquivo: {leituraPdf.arquivo}.{leituraPdf.ocr?' Leitura por OCR aplicada.':''} Ainda conferir: {leituraPdf.faltando.join(', ')||'campos preenchidos'}.</p>}</div>}<div className="grid gap-3 sm:grid-cols-2">{([['fornecedor','Fornecedor'],['documento','CNPJ / CPF (opcional)'],['descricao','Descrição'],['empresa','Empresa pagadora'],['centro_custo','Centro de custo'],['valor','Valor total (R$)'],['vencimento','Primeiro vencimento'],['n','Número de parcelas'],['intervalo','Intervalo em dias'],['observacoes','Observações']] as [keyof typeof initial,string][]).map(([k,l])=><label key={k} className="text-sm">{l}<Input type={k==='vencimento'?'date':['valor','n','intervalo'].includes(k)?'number':'text'} step={k==='valor'?'0.01':undefined} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
 <label className="text-sm">Categoria<select className="w-full border rounded p-2 bg-background" value={form.categoria} onChange={e=>set('categoria',e.target.value)}><option value="">Selecione uma categoria</option>{categoriasBoleto.map(categoria=><option key={categoria} value={categoria}>{categoria}</option>)}</select></label>
 <label className="text-sm">Forma<select className="w-full border rounded p-2 bg-background" value={form.forma} onChange={e=>set('forma',e.target.value)}>{[['boleto','Boleto'],['pix','PIX'],['transferencia','Transferência'],['debito','Débito'],['outro','Outro']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
 <label className="text-sm">Linha digitável opcional (47 ou 48 dígitos)<Input value={form.linha} onChange={e=>set('linha',e.target.value)}/></label><Button variant="outline" onClick={ler}>Validar linha e sugerir valor</Button><p className="text-xs text-muted-foreground">Confirme o vencimento no documento. O módulo nunca presume uma data ambígua nem o beneficiário a partir do código.</p><Button disabled={busy} onClick={salvar}>Cadastrar compromisso</Button></CardContent></Card></TabsContent>
 <TabsContent value="abertos"><div className="flex flex-wrap gap-2 mb-4"><Input className="max-w-sm" placeholder="Fornecedor, empresa ou descrição" value={busca} onChange={e=>setBusca(e.target.value)}/><select className="border rounded p-2 bg-background" value={filtro} onChange={e=>setFiltro(e.target.value)}>{[['todos','Todos'],['vencidos','Vencidos'],['hoje','Hoje'],['7','Próximos 7 dias'],['alertas',`A vencer em ${configAlerta.dias_alerta} dias`],['sem','Sem vínculo'],['revisar','Revisar']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>{tabela(filtrar(abertos))}</TabsContent>
 <TabsContent value="calendario"><label>Mês <Input className="max-w-xs" type="month" value={mes} onChange={e=>setMes(e.target.value)}/></label><div className="grid gap-2 mt-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">{Array.from({length:31},(_,i)=>mes+'-'+String(i+1).padStart(2,'0')).filter(v=>Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v).map(v=><Card key={v}><CardContent className="p-3"><strong>{dataBr(v)}</strong><p>{money(total(abertos.filter(b=>b.vencimento===v)))}</p>{abertos.filter(b=>b.vencimento===v).map(b=><button key={b.id} className="block text-xs underline text-left" onClick={()=>setSelected(b.id)}>{b.fornecedor}</button>)}</CardContent></Card>)}</div></TabsContent>
 <TabsContent value="documentos"><div className="flex items-center justify-between gap-2 mb-3"><p className="text-sm text-muted-foreground">Arquivos privados anexados aos compromissos. Somente usuários com acesso ao módulo podem abri-los.</p><Button variant="outline" size="sm" onClick={()=>void carregarDocumentos()}>Atualizar</Button></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th>Documento</th><th>Fornecedor</th><th>Vencimento</th><th>Enviado em</th><th></th></tr></thead><tbody>{documentos.map(d=><tr key={d.id} className="border-b"><td className="py-3">{d.nome_original}<div className="text-xs text-muted-foreground">{d.tipo}</div></td><td>{d.boletos_compromissos?.fornecedor||'—'}<div className="text-xs text-muted-foreground">{d.boletos_compromissos?.descricao||''}</div></td><td>{dataBr(d.boletos_compromissos?.vencimento||null)}</td><td>{new Date(d.created_at).toLocaleDateString('pt-BR')}</td><td><Button size="sm" variant="outline" onClick={()=>void baixarDocumento(d.caminho_storage)}>Visualizar</Button></td></tr>)}</tbody></table>{!documentos.length&&<p className="p-4 text-muted-foreground">Nenhum documento disponível. Anexe arquivos aos compromissos após aplicar as migrações.</p>}</div></TabsContent>
 <TabsContent value="integracao"><p className="mb-3 text-sm">Área avançada para a equipe financeira. Ela mostra a ligação opcional entre um boleto já cadastrado e o lançamento correspondente vindo da planilha Página 54, que já alimenta o Financeiro. Não cria lançamentos nem altera a planilha. Um vínculo confirmado permite reconhecer um pagamento informado pela fonte; agendamento não significa pagamento nem conciliação bancária.</p>{tabela(rows.filter(b=>b.estado_integracao==='revisar'||(!b.pagina54_id&&aberto(b))))}{tabela(rows.filter(b=>b.pagina54_id&&b.estado_integracao!=='revisar'))}</TabsContent>
 <TabsContent value="historico">{tabela(rows.filter(b=>!aberto(b)))}</TabsContent>
 <TabsContent value="configuracoes"><Card><CardHeader><CardTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-amber-300"/>Alertas de vencimento</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm text-muted-foreground">Este parâmetro vale para todos os usuários que têm acesso à Gestão de Boletos. O sino no topo mostra apenas compromissos ainda em aberto.</p>{!configAlerta.pode_configurar&&<p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Você pode consultar os alertas, mas somente administradores ou usuários com a permissão geral de configurações podem alterá-los.</p>}<label className="flex items-center justify-between gap-3 rounded-lg border p-3"><span><strong className="block text-sm">Ativar alertas</strong><span className="text-xs text-muted-foreground">Exibe a notificação no topo do sistema.</span></span><input type="checkbox" disabled={!configAlerta.pode_configurar} className="h-4 w-4 accent-primary disabled:cursor-not-allowed disabled:opacity-50" checked={configAlerta.alertas_ativos} onChange={e=>setConfigAlerta(c=>({...c,alertas_ativos:e.target.checked}))}/></label><label className="block max-w-xs text-sm">Avisar com antecedência de<Input disabled={!configAlerta.pode_configurar} className="mt-1" min="1" max="180" type="number" value={configAlerta.dias_alerta} onChange={e=>setConfigAlerta(c=>({...c,dias_alerta:Number(e.target.value)}))}/><span className="mt-1 block text-xs text-muted-foreground">De 1 a 180 dias.</span></label><Button disabled={busy||!configAlerta.pode_configurar} onClick={()=>void salvarConfigAlertas()}>Salvar alertas</Button></CardContent></Card></TabsContent></Tabs>
 {atual&&<Card><CardHeader><div className="flex justify-between gap-2"><CardTitle>{atual.fornecedor} · {status(atual)}</CardTitle><Button variant="outline" onClick={()=>setSelected(null)}>Fechar</Button></div></CardHeader><CardContent className="space-y-3"><p>{atual.descricao} — {money(atual.valor)} · vencimento {dataBr(atual.vencimento)} (original {dataBr(atual.vencimento_original)})</p><p>Vínculo: {atual.pagina54_id||'Nenhum'} · Página 54: {atual.situacao_planilha||'—'} · Data: {dataBr(atual.data_planilha)} · Valor: {atual.valor_planilha==null?'—':money(atual.valor_planilha)}</p><p>Pagamento manual: {dataBr(atual.data_pagamento)} · Programação: {dataBr(atual.data_programada)} · Sincronização da fonte: {atual.sync_em||'—'}</p>
 {atual.linha_digitavel&&<Button variant="outline" onClick={()=>void navigator.clipboard.writeText(atual.linha_digitavel!)}>Copiar linha digitável</Button>}
 {perms.vincular&&!atual.pagina54_id&&aberto(atual)&&<div className="space-y-2 border rounded p-3"><strong>Vincular Página 54</strong><Input placeholder="Trecho da descrição" value={termo} onChange={e=>setTermo(e.target.value)}/><Button disabled={busy||termo.trim().length<3} onClick={pesquisar}>Buscar lançamentos</Button>{candidatos.map(c=><div key={c.id} className="flex flex-wrap gap-2 items-center border-t py-2"><span>{c.descricao} · {money(c.valor)} · {dataBr(c.data_prevista)} · {c.situacao}</span><Button size="sm" variant="outline" disabled={busy} onClick={()=>vincular(c)}>Confirmar vínculo</Button></div>)}</div>}
 {aberto(atual)&&(perms.editar||perms.pagar)&&<div className="space-y-2 border rounded p-3"><strong>Ações do boleto</strong><p className="text-xs text-muted-foreground">Cancelar inativa o boleto e preserva o histórico e os documentos. A baixa manual marca o boleto como pago pelo valor integral.</p><div className="flex flex-wrap gap-2">{perms.pagar&&<Button type="button" onClick={()=>{setAcao('pagar');setDataAcao(hoje);setValorAcao(String(atual.valor));}}>Dar baixa</Button>}{perms.editar&&<Button type="button" variant="destructive" onClick={()=>{setAcao('cancelar');setDataAcao('');}}>Cancelar / inativar</Button>}{perms.editar&&!atual.pagina54_id&&!pago(atual)&&<Button type="button" variant="destructive" disabled={busy} onClick={excluir}>Excluir definitivamente</Button>}</div><select className="border rounded p-2 bg-background w-full" value={acao} onChange={e=>setAcao(e.target.value)}><option value="">Selecione uma ação</option>{perms.editar&&<><option value="programar">Programar pagamento</option><option value="renegociar">Renegociar vencimento</option><option value="cancelar">Cancelar / inativar</option></>}{perms.pagar&&<option value="pagar">Dar baixa manual</option>}</select>{acao!=='cancelar'&&<Input type="date" value={dataAcao} onChange={e=>setDataAcao(e.target.value)}/>} {acao==='pagar'&&<Input type="number" step="0.01" value={valorAcao} onChange={e=>setValorAcao(e.target.value)}/>}<Input placeholder={acao==='cancelar'?'Motivo do cancelamento (obrigatório)':'Motivo ou observação'} value={motivo} onChange={e=>setMotivo(e.target.value)}/><Button disabled={busy||!acao||(acao==='pagar'?!perms.pagar:!perms.editar)} onClick={registrar}>{acao==='pagar'?'Confirmar baixa':acao==='cancelar'?'Confirmar cancelamento':'Confirmar ação'}</Button></div>}
 <div className="space-y-2"><strong>Documentos privados</strong>{docs.map(f=><div key={f.name}><Button variant="link" onClick={()=>void baixar(f.name)}>{f.name.slice(0,20)}…{f.name.slice(-4)}</Button></div>)}{perms.editar&&<><select className="border rounded p-2 bg-background" value={tipoDoc} onChange={e=>setTipoDoc(e.target.value)}><option value="boleto">Boleto</option><option value="nota_fiscal">Nota fiscal</option><option value="comprovante">Comprovante</option><option value="complementar">Complementar</option></select><Input type="file" multiple accept="application/pdf,image/png,image/jpeg" disabled={busy} onChange={e=>anexar(e.target.files)}/></>}</div>
 <details><summary>Histórico de alterações manuais</summary>{historico.map(h=><div key={h.id} className="border-b p-2 text-xs">{h.criado_em} — {h.antes?'Alteração':'Cadastro'} · {h.depois?.data_pagamento?'Baixa manual':h.depois?.cancelado_em?'Cancelamento':h.depois?.pagina54_id?'Vínculo':'Compromisso'}</div>)}</details>
 </CardContent></Card>}</section>;
}
