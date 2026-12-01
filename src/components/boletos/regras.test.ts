import { describe,it,expect } from 'vitest';
import { gerarParcelas,diasEntre,lerLinha47 } from './regras';
describe('gestão de boletos',()=>{
 it('divide centavos sem diferença',()=>{const p=gerarParcelas(100,3,'2026-12-01',30);expect(p.map(x=>x.valor)).toEqual([33.34,33.33,33.33]);expect(p[2].vencimento).toBe('2027-01-30')});
 it('rejeita vencimento impossível',()=>expect(()=>gerarParcelas(100,1,'2026-02-30',30)).toThrow());
 it('rejeita quantidade superior aos centavos',()=>expect(()=>gerarParcelas(0.01,2,'2026-12-01',30)).toThrow());
 it('calcula dias de calendário',()=>expect(diasEntre('2026-12-03','2026-12-01')).toBe(2));
 it('rejeita linha inválida',()=>expect(()=>lerLinha47('1'.repeat(47))).toThrow());
});
