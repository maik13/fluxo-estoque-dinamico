export const hojeSP = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const diasEntre = (a:string,b:string) => Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
export function gerarParcelas(total:number, n:number, inicio:string, intervalo:number) {
 if (!Number.isFinite(total)||!Number.isInteger(n)||n<1||n>120||!Number.isInteger(intervalo)||intervalo<1||!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) throw new Error('Parcelamento inválido');
 const c=Math.round(total*100), base=Date.parse(inicio+'T00:00:00Z');
 if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,10)!==inicio||c<n) throw new Error('Valor ou data inválida');
 return Array.from({length:n},(_,i)=>({valor:(Math.floor(c/n)+(i<c%n?1:0))/100,vencimento:new Date(base+i*intervalo*86400000).toISOString().slice(0,10),parcela:i+1,parcelas:n}));
}
const mod10=(s:string)=>{let sum=0;for(let i=s.length-1,w=2;i>=0;i--,w=w===2?1:2){const p=Number(s[i])*w;sum+=p>9?p-9:p}return (10-sum%10)%10};
const mod11Banco=(s:string)=>{let sum=0;for(let i=s.length-1,w=2;i>=0;i--,w=w===9?2:w+1)sum+=Number(s[i])*w;const r=11-sum%11;return r===0||r===10||r===11?1:r};
export function lerLinha47(input:string){
 const s=input.replace(/[.\s-]/g,'');
 if(!/^\d{47}$/.test(s))throw new Error('Informe 47 dígitos de boleto bancário. Arrecadação de 48 dígitos requer cadastro manual.');
 const campos=[s.slice(0,10),s.slice(10,21),s.slice(21,32)];
 if(campos.some(c=>mod10(c.slice(0,-1))!==Number(c.slice(-1))))throw new Error('Dígito verificador inválido');
 const codigo=s.slice(0,4)+s[32]+s.slice(33)+s.slice(4,9)+s.slice(10,20)+s.slice(21,31);
 if(mod11Banco(codigo.slice(0,4)+codigo.slice(5))!==Number(codigo[4]))throw new Error('Dígito geral inválido');
 const valor=Number(s.slice(37))/100, fator=Number(s.slice(33,37));
 // O mesmo fator pode representar datas de ciclos diferentes; usuário confirma o vencimento.
 const datas=fator===0?[]:[new Date(Date.UTC(1997,9,7)+fator*86400000).toISOString().slice(0,10),...(fator>=1000?[new Date(Date.UTC(2025,1,22)+(fator-1000)*86400000).toISOString().slice(0,10)]:[])];
 return {linha:s,valor:valor||null,datas};
}
