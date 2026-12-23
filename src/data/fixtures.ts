/**
 * MPL ID Season 18 regular season as it was really scheduled (72 series, 14 Aug - 18 Oct 2026).
 * One entry per matchday: week, day slot (0-2) and pairings in kick-off order.
 * Other seasons reuse the shape with the clubs drawn into different places.
 */
export interface FixtureDay {
  w: number;
  ri: number;
  pairs: [string, string][];
}

const RAW = `
1.0 EVOS-RRQ NAVI-AE
1.1 TLID-GEEK DEWA-RRQ EVOS-NAVI
1.2 TLID-DEWA BTR-GEEK AE-ONIC
2.0 TLID-NAVI BTR-DEWA
2.1 TLID-EVOS NAVI-GEEK ONIC-RRQ
2.2 DEWA-AE ONIC-BTR GEEK-EVOS
3.0 BTR-NAVI DEWA-GEEK
3.1 TLID-ONIC AE-EVOS RRQ-BTR
3.2 NAVI-ONIC GEEK-RRQ TLID-AE
4.0 NAVI-DEWA TLID-RRQ
4.1 DEWA-ONIC EVOS-BTR AE-GEEK
4.2 RRQ-NAVI ONIC-EVOS BTR-AE
5.0 EVOS-DEWA GEEK-ONIC
5.1 TLID-BTR AE-RRQ NAVI-EVOS
5.2 GEEK-TLID ONIC-AE RRQ-DEWA
6.0 ONIC-GEEK DEWA-EVOS
6.1 GEEK-NAVI RRQ-AE BTR-TLID
6.2 AE-DEWA BTR-ONIC EVOS-TLID
7.0 GEEK-BTR DEWA-TLID
7.1 AE-NAVI BTR-RRQ GEEK-DEWA
7.2 AE-TLID RRQ-EVOS ONIC-NAVI
8.0 AE-BTR NAVI-TLID
8.1 EVOS-ONIC RRQ-TLID DEWA-NAVI
8.2 EVOS-GEEK RRQ-ONIC DEWA-BTR
9.0 NAVI-RRQ GEEK-AE
9.1 ONIC-DEWA BTR-EVOS RRQ-GEEK
9.2 EVOS-AE NAVI-BTR ONIC-TLID`;

export const S18_FIXTURES: FixtureDay[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const [slot, ...pairs] = line.split(' ');
    const [w, ri] = slot.split('.').map(Number);
    return { w, ri, pairs: pairs.map((p) => p.split('-') as [string, string]) };
  });
