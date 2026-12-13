import { describe, expect, it } from 'vitest';
import { EMPTY_LINKS, rejoinOps, separateOps, type LinkOp } from './gameLinks';

const c = (platform: 'psn' | 'steam', id: string, title: string) => ({ platform, id, title });
const keys = (ops: LinkOp[]) => ops.map(([a, b, action]) => `${a.platform}/${a.id}~${b.platform}/${b.id}:${action}`);

const ps4 = c('psn', 'ps4', 'Persona 5 Royal');
const steam = c('steam', 'pc', 'Persona 5 Royal');
const p5 = c('psn', 'p5', 'Persona 5');

describe('separateOps', () => {
  it('separates a title-matched copy from the copies whose titles match', () => {
    expect(keys(separateOps(EMPTY_LINKS, steam, [ps4, p5]))).toEqual(['steam/pc~psn/ps4:split']);
  });

  it('takes back a "same" call rather than writing a separate one', () => {
    const links = { ...EMPTY_LINKS, merges: [['psn/p5', 'psn/ps4']] as [string, string][] };
    expect(keys(separateOps(links, p5, [ps4, steam]))).toEqual(['psn/p5~psn/ps4:null']);
  });

  it('separates from everything when it only joined through another copy', () => {
    const odd = c('steam', 'x', 'Something Else');
    expect(keys(separateOps(EMPTY_LINKS, odd, [ps4, p5]))).toEqual(['steam/x~psn/ps4:split', 'steam/x~psn/p5:split']);
  });
});

describe('rejoinOps', () => {
  it('only clears the separates when the title will match again', () => {
    const links = { ...EMPTY_LINKS, splits: [['psn/ps4', 'steam/pc']] as [string, string][] };
    expect(keys(rejoinOps(links, steam, [ps4, p5]))).toEqual(['psn/ps4~steam/pc:null']);
  });

  it('says "same" too when no title matches', () => {
    expect(keys(rejoinOps(EMPTY_LINKS, c('steam', 'x', 'P5R PC'), [ps4]))).toEqual(['psn/ps4~steam/x:merge']);
  });
});
