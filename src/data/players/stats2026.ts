import type { Role } from '../../types';

/**
 * What the players really did: per-game numbers of MPL ID S18 (id-mpl.com, playoffs included), MDL ID S14
 * (id-mdl.com), MPL PH S18 (ph-mpl.com) and MPL MY S18 (my.mpl.mobilelegends.com), read on 25 Dec 2026.
 * Hero pools of MPL ID from mlbbhub.com. data/players/ratings.ts turns them into attributes.
 */
export type League = 'MPL_ID' | 'MDL_ID' | 'MPL_PH' | 'MPL_MY';

/** ign | lane | games | kills | deaths | assists | kill participation in % | different heroes (MPL ID only) */
const RAW: Record<League, Record<string, string>> = {
  MPL_ID: {
    BTR: 'Morenoo|MID|67|2.31|1.63|7.54|78|12;EMANN|GOLD|67|2.75|1.90|5.12|63|18;Finn|ROAM|67|1.01|2.43|8.85|78|13;Nnael|JGL|67|4.55|2.46|4.96|76|12;Shogun|EXP|67|1.96|2.70|6.37|66|16',
    EVOS: 'Alberttt|JGL|40|4.08|1.77|4.53|81|10;Erlan|GOLD|45|2.62|1.42|4.07|60|16;Vell|EXP|10|2.20|1.70|5.60|66|8;Muezzaa|ROAM|33|0.67|3.52|8.30|80|13;Rendyy|EXP|40|2.05|2.90|5.00|61|17;DrianW|MID|5|2.20|1.20|4.00|79|3;Ryzaa|MID|40|1.88|1.85|7.03|77|12;EgaTzy|ROAM|12|0.83|2.33|7.75|77|8',
    RRQ: 'Rinz|MID|37|1.54|2.68|5.86|79|13;Idok|ROAM|39|0.85|3.26|6.15|77|14;Lynchh|EXP|41|1.39|3.22|4.63|67|16;Demonkite|JGL|18|2.33|1.94|3.17|73|6;Sutsujin|GOLD|35|2.86|2.57|2.83|63|12;Kuroky|GOLD|6|1.67|2.17|4.00|62|4;Clayyy|MID|4|1.25|2.50|4.00|88|4;Excellent99|ROAM|2|0.50|8.00|2.50|40|2;Faviannn|JGL|23|2.78|2.78|4.48|71|9',
    ONIC: 'Kiboy|ROAM|44|0.64|3.14|7.59|77|13;S A N Z|MID|17|2.24|1.41|6.06|81|8;Kairi|JGL|44|4.02|1.80|4.36|78|10;Lutpiii|EXP|44|1.02|2.77|6.07|66|14;Kelra|GOLD|44|2.84|1.34|4.61|69|15;SamueL|ROAM|5|1.60|3.60|5.60|65|3;Killuaa|MID|22|2.36|1.73|6.95|84|9',
    AE: 'Nino|EXP|49|1.65|2.53|5.96|61|16;Arfy|GOLD|49|3.96|2.04|3.96|63|14;alekk|ROAM|49|0.96|2.61|7.61|68|14;Hijumee|MID|49|2.16|2.18|7.53|77|12;Yazukee|JGL|49|3.82|2.45|5.04|71|11',
    GEEK: 'A B O Y|MID|39|2.13|2.18|6.59|81|12;KennzyySkie|GOLD|39|3.59|2.36|3.85|69|14;Nazara|JGL|15|2.20|2.40|3.53|67|8;MarceL|EXP|31|1.42|3.35|5.35|61|13;AudyTzy|ROAM|11|0.45|3.00|6.45|75|8;Febriii|EXP|8|0.38|3.12|5.62|61|5;Frenzyy|ROAM|28|0.50|2.96|7.32|68|12;Maykids|JGL|24|4.17|2.67|4.92|74|9',
    DEWA: 'Octa|MID|39|1.49|1.54|6.41|76|13;Maybeee|GOLD|39|2.38|1.54|3.95|61|12;QINN|EXP|39|2.13|3.18|5.18|70|14;Kayn|JGL|9|2.56|2.89|3.22|63|4;Itoshi Kesu|ROAM|16|0.25|3.75|6.62|66|8;Hazle|JGL|30|4.47|2.60|4.40|82|12;Shanee|ROAM|23|0.52|3.39|6.91|71|7',
    TLID: 'Aran|EXP|53|1.47|1.83|6.00|65|14;Kevin|JGL|53|4.26|2.13|4.64|78|10;Drichel|MID|53|1.98|1.40|6.94|78|12;Lyoni|ROAM|53|0.96|2.77|7.79|77|13;Keven|GOLD|53|2.75|1.28|4.72|65|12',
    NAVI: 'Karss|EXP|53|1.45|2.02|6.00|66;Aprho|ROAM|53|0.91|2.11|7.49|74|16;Andoryuuu|JGL|12|3.58|2.25|4.17|84|3;Zeonn|GOLD|53|2.32|1.02|4.38|59|12;Jiizee|MID|53|2.30|1.28|6.57|79|10;Joshua|JGL|41|4.51|2.05|4.46|76|9'
  },
  // Sanera's row on the site is broken (no kills), so he keeps the estimate from his awards
  MDL_ID: {
    AEX: 'Gebe|JGL|14|4.57|1.29|4.43|68;Jubrettt|MID|14|3.00|1.29|7.43|79;Alvinn|ROAM|14|1.36|1.86|8.21|72;Fawndeer|EXP|14|1.29|2.00|6.36|58;Garrtzy|GOLD|14|3.00|1.79|5.36|63',
    BTRA: 'Digimon Digi|GOLD|24|3.33|1.25|6.67|72;Ebioway|MID|10|6.60|1.60|5.80|78;Andy|ROAM|12|1.25|2.17|9.83|77;Vanz|JGL|2|0.50|1.50|4.50|77;Glenn|EXP|10|1.10|1.60|9.10|64',
    DUH: 'Gwinskie|EXP|14|1.36|3.00|6.14|66;Reitsuu|MID|14|1.14|1.21|8.36|84;Vlosee|JGL|14|4.50|1.79|3.71|73;Restlessss|GOLD|13|3.69|1.54|3.69|70;Davil|ROAM|4|1.00|1.50|8.50|88;Kymo|GOLD|1|3.00|5.00|12.0|75',
    EVS: 'Alevaa|ROAM|12|0.42|3.17|11.0|74;Reyna|JGL|12|4.25|1.92|7.25|75;Daniel|MID|7|3.43|2.00|8.86|77;Xzorr|GOLD|12|5.08|1.50|4.75|64;Fluffy|EXP|12|2.58|3.25|8.08|70',
    GFJR: 'Bryann|EXP|17|1.53|2.82|5.53|66;Shevv|GOLD|17|2.94|2.12|4.18|66;Zyles|MID|17|1.47|1.65|7.18|81;Lionel|JGL|17|3.88|2.41|3.35|68;Yanboy|ROAM|9|0.89|3.00|4.89|63',
    ONCP: 'Fenzu|GOLD|13|4.00|1.54|5.54|72;Kizuki|MID|13|1.85|2.00|9.08|83;B E N Z|GOLD|4|1.50|1.75|7.25|58;R1CKJ|EXP|17|1.76|2.82|7.88|71;xMagic|MID|4|2.25|1.00|8.50|72;Frans|JGL|17|6.06|1.76|4.59|78;Virgi|ROAM|17|0.47|2.65|9.53|73',
    RRQS: 'REXLONA|MID|16|1.56|1.94|8.12|78;Zuneskie|JGL|3|1.67|2.33|3.67|76;CHENN|JGL|13|4.54|1.85|5.62|74;Gentz|EXP|14|2.00|1.79|5.36|59;Danielsa|ROAM|16|0.81|3.31|7.06|63;ToYy|GOLD|16|4.06|0.94|4.00|65;Hanzzyd|EXP|2|2.00|4.00|5.00|61',
    TLAC: 'Valderaa|EXP|12|2.83|3.17|7.25|60;Widy|ROAM|12|1.17|3.67|11.25|74;Kryos|GOLD|12|4.25|1.50|7.17|68;Yagaqtt|MID|12|2.58|1.75|10.5|78;Woshipaul|JGL|12|5.83|1.92|4.83|64',
    KAGE: 'Gangrimm|MID|19|2.16|2.05|9.00|83;Bosskiddzy|ROAM|19|0.74|3.11|9.11|73;Nanjet|JGL|19|5.21|1.63|5.37|79;MingFei|GOLD|19|4.05|1.21|5.79|73;Ghizaoo|EXP|19|1.32|2.84|7.63|66',
    NAVJ: 'Daviannn|EXP|16|1.31|2.69|4.19|67;SuperPinzz|MID|16|2.00|1.88|4.44|79;Renn|JGL|16|1.88|2.38|4.38|76;KAZEEmen|ROAM|16|0.50|2.44|5.69|76;Kell|GOLD|16|2.50|1.75|3.19|69',
    VESA: 'Hirai|EXP|15|0.80|2.27|3.33|48;Ditzz|MID|17|1.65|1.12|4.12|75;Soraaqt|JGL|17|2.53|2.47|4.18|87;Nelsennn|ROAM|17|0.65|2.59|5.12|75;Enyx|JGL|2|0.50|1.50|0.50|75',
    SE: 'Nil|ROAM|11|0.73|2.36|4.00|72;Norea|GOLD|11|2.00|1.27|2.09|62;Ciell|JGL|11|2.09|3.09|3.09|79;Soleh|MID|7|1.14|1.14|3.57|77;Yummy|EXP|9|0.56|2.44|3.89|61;Ryeel|EXP|2|0.50|4.00|2.00|83',
    TRIX: 'Ikooo|EXP|14|1.43|2.79|4.93|58;Jenkminaire|MID|14|1.29|1.79|5.86|65;Uzivert|ROAM|14|0.36|3.64|6.29|61;Hansviana|JGL|14|3.64|3.14|3.71|67;Zwhywhy|GOLD|14|4.21|2.43|3.50|71',
    CFG: 'Lamelo|MID|13|2.00|1.69|6.00|76;Adoyzz|EXP|13|2.00|3.38|4.62|63;MauL|GOLD|13|2.77|1.54|3.31|58;DrianLex|ROAM|13|0.54|3.23|6.15|64;LevKun|JGL|13|3.15|2.38|4.15|70',
    VL: 'Inaya|GOLD|15|3.47|1.87|3.80|65;Pierre|JGL|15|3.80|2.60|4.53|75;Zixe|EXP|15|1.40|3.20|5.60|63;ParhanZ|ROAM|15|0.73|4.27|8.13|80;Nicolenicole|MID|15|1.73|2.27|7.47|83'
  },
  MPL_PH: {
    ONPH: 'Super Frince|MID|46|1.54|1.11|5.37|81;K1NGKONG|JGL|46|3.02|1.35|3.46|76;Super Yoshi|ROAM|17|0.88|1.71|7.29|84;Savero|GOLD|46|2.43|0.98|3.17|65;Kirk|EXP|46|0.89|2.00|5.37|73;Brusko|ROAM|29|0.55|2.55|5.38|75',
    OMG: 'Minguin|MID|38|1.50|1.34|5.63|76;Perkziva|ROAM|38|1.13|2.39|5.92|75;Raizen|JGL|38|3.34|2.45|3.53|74;Louis|EXP|38|0.89|2.08|5.24|66;Cull|GOLD|38|2.47|1.53|3.16|60',
    TNC: 'Zehn|ROAM|41|0.59|2.88|5.24|71;Zaida|JGL|41|2.93|1.95|3.34|76;Vin|MID|41|1.22|1.76|5.20|78;Jowm|GOLD|41|2.32|1.54|2.78|62;Ryota|EXP|41|1.17|2.95|4.00|63',
    APBR: 'Escalera|ROAM|17|0.35|3.06|3.59|68;Jamespangks|JGL|33|3.06|1.67|2.48|78;Shizou|GOLD|33|1.45|1.42|2.39|54;LanceCy|MID|33|1.06|2.30|4.03|72;JMPINKMAN|EXP|33|1.00|2.24|3.64|65',
    RORA: 'Light|ROAM|60|0.73|2.55|7.68|77;Koyl|JGL|60|3.60|2.37|4.93|78;Nathzz|EXP|60|1.05|2.57|6.55|69;Yue|MID|60|2.10|1.40|6.85|82;Domeng|GOLD|60|3.48|1.48|4.43|72',
    TLPH: 'Sanford|EXP|45|1.51|2.20|6.93|71;Jaypee|ROAM|45|0.76|2.16|8.73|80;KarlTzy|JGL|45|4.36|1.40|4.62|76;Sanji|MID|45|2.11|1.71|6.96|76;Teddyqt|GOLD|45|3.13|1.24|4.71|66',
    TWPH: 'Tracy|ROAM|31|0.65|3.03|4.19|80;Sionnn|MID|31|0.94|1.68|3.90|80;Lansu|EXP|31|1.00|2.42|2.84|64;Sensu1|JGL|9|1.11|2.22|1.33|65;Bennyqt|GOLD|31|1.32|1.06|1.94|54',
    FLCN: 'Owgwen|ROAM|50|1.10|2.06|8.32|79;Kyle|JGL|50|3.74|1.70|4.84|72;Super Marco|GOLD|50|3.36|1.02|4.74|68;Flap|EXP|50|0.96|2.28|7.30|69;Hadji|MID|50|2.80|1.48|6.42|77'
  },
  MPL_MY: {
    SRG: 'Sekys|JGL|45|4.47|1.98|5.47|71;Innocent|GOLD|45|3.62|1.04|5.13|63;Yums|ROAM|45|1.13|2.20|9.44|76;Kramm|EXP|45|1.93|1.82|7.58|68;Stormie|MID|45|2.80|1.31|8.13|78',
    VMS: 'Error 404|JGL|49|3.90|2.10|4.82|75;Zqeef|ROAM|53|0.64|2.62|7.74|73;Claw Kun|MID|53|1.81|0.96|7.40|80;Natco|GOLD|53|3.42|1.60|4.38|68;EyyMal|JGL|4|4.25|1.25|3.25|67',
    REY: 'Kyym|MID|52|1.71|1.98|6.37|76;NovaXcobar|ROAM|52|0.88|2.54|6.62|71;Dolynn|JGL|52|3.98|2.12|3.83|73;Cliveee|GOLD|52|2.90|0.94|4.17|67;JWen|EXP|1|2.00|0.50|6.00|62;Sepat|EXP|43|1.26|3.07|5.51|61',
    FLMY: 'Garyy|JGL|36|3.58|2.39|4.44|73;Xorn|ROAM|36|0.83|2.42|7.64|77;3Mar|EXP|36|1.42|2.61|5.44|62;uK1r|MID|36|2.36|1.44|6.50|80;Vanix|GOLD|36|2.86|1.58|4.22|64',
    BTRM: 'Amzziq|GOLD|8|2.38|2.00|4.25|60;CikuGais|GOLD|39|2.95|2.28|3.90|68;Zieyy|MID|47|1.79|2.11|6.04|77;Chibii|JGL|47|3.81|2.87|3.60|72;Jeymz|EXP|47|1.00|2.53|5.21|61;GRboy|ROAM|47|0.79|3.04|6.98|76',
    IGMY: 'Ye3|EXP|38|1.74|2.53|3.66|52;Atannn|ROAM|32|0.59|2.72|7.25|77;Treacky|MID|38|2.21|2.13|6.18|81;Lunnn|JGL|38|3.34|2.18|4.95|80;Rezza|EXP|6|0.67|4.33|7.50|73;Rokji|GOLD|38|2.50|1.50|4.05|63',
    TORA: 'LehTzy|EXP|12|0.75|4.42|3.00|62;Addboy|ROAM|6|0.17|3.50|2.67|89;Yehezkiel|MID|35|1.40|1.86|5.94|81;Izzshiki|GOLD|4|0.50|2.75|2.75|68;Super Kenn|JGL|35|3.54|2.17|3.49|78;Loleal|GOLD|31|2.26|2.06|3.77|63;Smooth|EXP|23|1.61|2.70|4.70|60'
  }
};

export interface StatLine {
  ign: string;
  league: League;
  team: string;
  role: Role;
  games: number;
  k: number;
  d: number;
  a: number;
  kp: number;
  heroes?: number;
}

export const STATS: StatLine[] = (Object.entries(RAW) as [League, Record<string, string>][]).flatMap(([league, teams]) =>
  Object.entries(teams).flatMap(([team, rows]) =>
    rows.split(';').map((row) => {
      const [ign, role, games, k, d, a, kp, heroes] = row.split('|');
      return { ign, league, team, role: role as Role, games: +games, k: +k, d: +d, a: +a, kp: +kp, heroes: heroes ? +heroes : undefined };
    })
  )
);

/** Most played heroes in MPL ID S18, limited to heroes the game has. */
export const TOP_HEROES: Record<string, string[]> = Object.fromEntries(
  (
    'Shogun:Uranus,Freya,Phoveus;Vell:Minotaur,Aulus,Uranus;Rendyy:Cici,Uranus,Alice;Lynchh:Uranus,Esmeralda,Freya;Lutpiii:Uranus,Alice,Barats;Nino:Barats,Uranus,Atlas;MarceL:Barats,Uranus,Arlott;Febriii:Alice,Phoveus,Barats;QINN:Alice,Arlott,Aulus;Aran:Barats,Freya,Minotaur;' +
    'Nnael:Nolan,Hirara,Aulus;Alberttt:Paquito,Hirara,Suyou;Demonkite:Hirara,Paquito,Lancelot;Faviannn:Nolan,Alpha,Aulus;Kairi:Hirara,Nolan,Aulus;Yazukee:Hirara,Nolan,Suyou;Nazara:Paquito,Fanny,Hirara;Maykids:Aulus,Hirara,Nolan;Kayn:Hirara,Nolan,Suyou;Hazle:Aulus,Hirara,Fanny;Kevin:Hirara,Paquito,Aulus;Andoryuuu:Hirara,Paquito,Ling;Joshua:Paquito,Hirara,Nolan;' +
    'Morenoo:Selena,Novaria,Zhuxin;DrianW:Eudora,Lylia,Selena;Ryzaa:Lylia,Valentina,Zhuxin;Rinz:Eudora,Zhuxin,Valentina;Clayyy:Eudora,Pharsa,Zhuxin;S A N Z:Eudora,Selena,Mathilda;Killuaa:Zhuxin,Valentina,Lylia;Hijumee:Zhuxin,Eudora,Valentina;A B O Y:Zhuxin,Eudora,Lylia;Octa:Eudora,Selena,Valentina;Drichel:Zhuxin,Zetian,Selena;Jiizee:Zhuxin,Valentina,Lylia;' +
    'EMANN:Cici,Chou,Claude;Erlan:Melissa,Freya,Claude;Sutsujin:Paquito,Brody,Aulus;Kuroky:Brody,Claude,Melissa;Kelra:Claude,Melissa,Harith;Arfy:Paquito,Claude,Melissa;KennzyySkie:Brody,Masha,Claude;Maybeee:Claude,Paquito,Brody;Keven:Claude,Cici,Melissa;Zeonn:Claude,Cici,Melissa;' +
    'Finn:Gloo,Marcel,Atlas;Muezzaa:Belerick,Carmilla,Gatotkaca;EgaTzy:Carmilla,Minotaur,Belerick;Idok:Gatotkaca,Minotaur,Belerick;Excellent99:Belerick,Gatotkaca,Tigreal;Kiboy:Atlas,Belerick,Chou;alekk:Gloo,Atlas,Gatotkaca;AudyTzy:Kaja,Belerick,Atlas;Frenzyy:Belerick,Atlas,Gatotkaca;Itoshi Kesu:Belerick,Gloo,Gatotkaca;Shanee:Minotaur,Carmilla,Belerick;Lyoni:Atlas,Belerick,Carmilla;Aprho:Belerick,Marcel,Gatotkaca'
  )
    .split(';')
    .map((x) => x.split(':'))
    .map(([ign, heroes]) => [ign, heroes.split(',')])
);
