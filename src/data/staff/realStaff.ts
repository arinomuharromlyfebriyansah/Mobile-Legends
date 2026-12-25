/**
 * Real people who have worked as assistant coach, analyst or coach in Mobile Legends, from the owner's research
 * of December 2026 (Liquipedia, Wikipedia, id-mpl.com, club announcements). Only what those sources say about
 * their work: no invented biographies, ages or private facts.
 *
 * nick | real name | country | posts, the main one first (A assistant, N analyst, C coach)
 *   | level (1 MPL ID and PH, 2 MPL MY, 3 other countries, 4 MDL and local events) | years on record
 *   | best result of his team while in the post (W world title or MSC, M national title, F final, D MDL title)
 *   | how sure the source is (T high, S medium, R low) | teams
 */
const ROWS = `
Pahlevi|Muhammad Reza Pahlevi|ID|A,C|1|5|M|T|AURA Fire 2021–24, Team Liquid ID 2024–26
Styx|Michael Abraham|ID|A,N,C|1|3|F|T|Pendekar 2023–24, Alter Ego X 2024, Alter Ego 2024–26
Jacklee|Hafizun Ahmad|ID|A,N,C|1|5|F|T|Dewa United 2022–25, NAVI 2025–26
Vivy|Muhammad Vikrie Ramadhan|ID|A,N|1|4||T|Rebellion 2022–24, GamesMY Kelantan 2025–26, Geek Fam ID 2026
Baloyskie|Allen Jedric Baloy|PH|A|1|1||T|ONIC 2026
Rubenhood|Ruben Agusta|ID|A,N,C|1|1|M|T|NAVI Junior 2026, Bigetron Academy 2026, Bigetron 2026
Link|Jaycee Cariaga Christopher Nieles|PH|A|1|2||T|TODAK 2025, RRQ Tora 2026, Dewa United 2026
Caleb|Tesista Kayleb|ID|A,N,C|1|5||T|EVOS Icon 2022–23, EVOS 2023–25, Team Rey 2026, RRQ 2026
NMM|Rasyid Kevin Perwira|ID|N,A|1|3|F|T|Pajajaran 2023, Bigetron 2024, RRQ 2024–26
Rave|Fadhil Abdurahman|ID|A,N,C|1|4||T|RRQ 2023–26, RRQ Sena 2026
Raiden|Farhan Aditya Rizky|ID|A,N|1|2||T|NAVI 2025, Dewa United 2026
REKT|Gustian Hidayat|ID|A,C|1|2||S|Alter Ego 2024–25
Dora|Derry Santiriani Pratama|ID|N,A,C|1|3||T|Geek Fam ID 2024–26
Facehugger|Usep Satiawan|ID|N,A|1|3|M|T|AURA Fire 2024, Team Liquid ID 2024–26
H a n|Abdullah Fikri Handi Saputra|ID|N|1|1|F|T|NAVI 2026
Her|Heri|ID|N|1|1|M|T|Bigetron 2026
Laufeyson|Fawzan Herdiatna|ID|N,C|1|1||T|Dewa United Heka 2026, Dewa United 2026
SamoHt|Thomas Budiman|ID|N,C|1|2||T|EVOS Icon 2025–26, EVOS 2026
Bravo|Akbar Tubagus Wira Nida|ID|N,C|1|2||T|EVOS 2025–26
Aceng|Dian Agusta|ID|N|1|3||T|Dewa United Heka 2024–25, Dewa United 2025–26
Paddington|Riyan Febriyanto|ID|N,A,C|1|4|M|T|Dewa United 2023, ONIC 2025–26, ONIC Prime 2026
Pauuu|Jian Paulo Magno Munsayac|PH|N,A,C|1|5|D|T|Bren 2022, Bigetron 2022–23, RRQ Kaito 2023–25, RRQ 2025–26, AC Esports 2026
Frizzyyy|Cafrizky Rizaldy|ID|N|1|1||T|Geek Fam ID 2026
Nafari|Azam Aljabar Nafari|ID|A,N,C|1|4||T|Alter Ego 2023–26, TODAK 2025
TaxStump|Stenley Hermawan|ID|N,A|1|4||T|AURA Fire 2021, EVOS 2022–25
Zetsuna||ID|N|1|1||T|ONIC 2024–25
Theonael|Theodorus Valendra Natanael|ID|C,A|1|2|M|S|Bigetron 2025–26
Speechless|Hugo Arihadrian Wilatantra|ID|C,A|4|1|D|T|Bigetron Academy 2026
Dom|Dominique Frans Leonard|ID|A,N,C|4|2||T|RRQ Sena 2025–26
Qull||ID|N|4|2||R|NAVI Junior 2025–26
DevKoch|Devara Reynanda Putra|ID|N,A|2|2||T|TODAK 2025, Alter Ego X 2026
Watt|Supriadi Dwi Putra|ID|N,C|1|2||T|Dewa United 2025, MDL ID S14 2026
Arss|Arasy Zamanullail|ID|N,A,C|1|4||T|Alter Ego 2022–24, MDL ID S14 2026
Weyz|Kevin Setiawan|ID|N,A|1|2||T|Rebellion 2022, MDL ID S14 2026
Wuraaaah|Hans Solano|PH|A,C|1|3||T|ONIC PH 2023–24, Geek Fam ID 2024–25, Omega 2025–26
Somnuszen||PH|A|2|1||R|Bigetron MY 2026
Fiel|Petra Giovanni|ID|A,N|1|4|F|T|RRQ 2021–24
Bangduk||ID|A|1|1||S|RRQ 2023
Acil||ID|N,C|1|2|F|S|RRQ 2022–23
Mars|Ahmad Marsam Fakhre|ID|A,C|1|4|M|T|ONIC 2020–23
Skipper||ID|N|1|1||S|ONIC 2021
Hyde O'Brien|Ade Setiawan Pamungkas|ID|N|1|3|W|T|EVOS 2019–21
Vellion||ID|A|1|2||T|EVOS 2021–22
Age|Steven Andreas Gunawan|ID|A,N,C|1|3|F|T|EVOS 2022–24
Theo|John Theo Guinto Eusebio|PH|A,N,C|1|2|F|T|RSG PH 2023–24, EVOS 2024
Caesius|Ilyas Rahmanda|ID|N,A|1|3||T|Alter Ego 2021–22, MPL ID S14 2024
Chester|Adimas Andoko|ID|N,C|1|2||T|Alter Ego 2020–22, Alter Ego X 2022
Razeboy|Muhammad Farizudin|ID|A,N|1|3||T|Bigetron 2022–24
Tazy|Tasia Eda Lestari|ID|A|1|1||T|Bigetron 2025, Aero Esports 2025
Mozia|Aditya Kusuma Putra|ID|N,A|1|1||T|Bigetron 2022, timnas Indonesia
YOTA|Pratama Indraputra|ID|N|1|2||T|Bigetron 2021–22
Todd||ID|N|1|1||T|Bigetron 2022
Falah||ID|A,C|1|1||S|MPL ID S12 2023, timnas Indonesia
Zeltron||ID|A|1|1||S|Geek Fam ID 2026
G|Afrindo Valentino|ID|N,C|1|4||T|EVOS Icon 2020–22, EVOS 2024, Team Vamos 2026
Naitomea|Muhammad|ID|N,C|1|3||T|EVOS Icon 2023–24, EVOS 2024, Dewa United Heka 2026
Winaldo||ID|N|4|1||T|Dewa United Heka 2023
Heyden|Raden Ananda Nursundayana|ID|C,N|4|3||T|ONIC Prime 2024–26
Cikoo|Rizky Andika Saputra|ID|A,C|1|4||T|Rebellion 2022–24, ONIC Prime 2025–26
J3NN||ID|A|4|1||S|MDL ID S11 2025
Rogue||ID|N|4|1||S|MDL ID S11 2025
BBG||ID|N,C|4|2||S|EVOS Icon 2022–23, MDL ID S14 2026
Ryu.argatm||ID|N|4|1||S|MDL ID S14 2026
Stewart|Yoel Stewart Tiolamon|ID|A,C|2|3||S|EVOS Icon 2020–21, Aero Esports 2025, timnas Indonesia
Rirvi||ID|A|4|1||S|OPI Pegasus
Ruben|Ruben Sutanto|ID|C|1|3||T|Geek Fam ID 2021–23
HeyZuleee||ID|C|4|2||T|Geek Fam ID Jr 2022–23
Renz|Reno Reynaldi|ID|C|4|2||T|Geek Fam ID Jr 2023–24
Yoru||ID|C|4|2||S|Geek Fam ID Jr 2024–25
Junn||ID|C|4|2||S|Geek Fam ID Jr 2025–26
Julh||ID|C|4|2||S|NAVI Junior 2025, Geek Fam ID Jr 2026
Rfabz||ID|C|4|2||T|EVOS Icon 2024–25
Rupture|Advent Valma|ID|C|4|1|F|S|EVOS Icon 2026
Nexyz||ID|C|4|1||S|Dewa United Heka 2023
Fluent|Alanuari Wicaksono|ID|C|4|2||S|NAVI Junior 2025–26
Yudhs||ID|C|4|1||S|MDL ID S14 2026
Cassanovic||ID|C|4|1||S|MDL ID S14 2026
Berzaghi||ID|C|4|1||S|MDL ID S14 2026
Madamatsu||ID|C|4|1||S|RRQ Sena 2022
Farr||ID|C|4|1||S|Rebellion Blitz 2024
Robox||ID|C|4|2||T|ONIC Prime 2022–23
Barbossa|Arya Al Nazhari|ID|N,C|1|2||S|Bigetron 2025–26, Bigetron MY 2026, Team Liquid Academy ID 2026
Bilbo||ID|C|4|1||S|Team Liquid Academy ID 2026
SN4P|Allec Monsseur Alvarado Alberto|PH|A,N|1|3|M|T|Omega 2024–26, Team Liquid PH 2026
Moody|Mohammad Samal|PH|A|1|2|F|T|TL Academy PH 2024–25, TNC x Voltes 2025, Team Falcons PH 2026
VR3N|Vrendon Consul Pesebre|PH|N,A|1|4|W|T|AP.Bren 2023, Team Spirit 2024, Team Falcons PH 2026
Haze|Jeniel Bata-Anon|PH|A,C|1|4|W|T|Minana 2023–24, ONIC PH 2024–26
Xy|John Christopher Bernardino|PH|N|1|1||T|ONIC PH 2026
Dex Star|Dexter Louise Cruz Alaba|PH|A,N|1|5|W|T|Blacklist 2022–24, Aurora PH 2024–26
Yecs|Justin Ericson Yecla|PH|A,N|1|2||T|ONIC Uprising 2024–25, Aurora PH 2026
Lembot|Lemuel Josh Lucban|PH|A|1|3||T|Omega 2024–26
ESON|Mark Jayson Gerardo|PH|A,C|1|2||S|Blacklist Academy 2023–24, Twisted Minds PH 2026
Yobabz||PH|A,N|1|1||T|AP.Bren 2026
Hito|Robert Remar Candoy|PH|A|1|2||T|TNC 2025–26
Bluffzy|Mark Kevin Delos Reyes Reyes|PH|A,N,C|1|2||T|Geek Fam ID 2025, ONIC PH 2026, CyberHero 2026
Midnight|Neil De Guzman|PH|A,N|1|3||T|Nexplay EVOS, Gaimin Gladiators 2025–26
Cody Banks|Lenard Joseph Merano|PH|A,N|2|3||T|Bleed 2024, HomeBois 2024–25, ONIC 2026, Bigetron MY 2026
Kenji||PH|A,C|2|1||R|Bigetron MY 2026
Arcadia|Michael Angelo Bocado|PH|C,A,N|1|6|W|T|ECHO 2020–21, RRQ 2022, Selangor Red Giants 2023–26
Master the Basics|Aniel Jiandani|PH|C,A|1|5|W|T|Blacklist 2022–23, Aurora PH 2024–26
Trebor||PH|A,C|1|3|M|S|ECHO 2022, AP.Bren 2024, Team Falcons PH 2025
Coco|Ralph Sampang|PH|N|1|2|W|T|Bren 2020–21
Bom|Jerome Domingo|PH|N,A|1|2||T|AP.Bren 2025–26
Cjay|Ronnel Jayson Espinosa Calinawan|PH|A,C|1|2||T|Team Liquid PH 2024, AP.Bren 2025, Team Rey 2025
P4kbet|Jomie Abalos|PH|A|2|2||T|AP.Bren 2025, Team Vamos 2025–26
Wolf|Caisam Yvez Nopueto|PH|N,C|1|4||T|ONIC PH 2020–21, TNC 2024, ONIC PH 2026
Jeff|Jeffrey Orquiola Manforte|PH|A,C|1|3||T|ONIC PH 2023, HomeBois 2024, timnas Filipina 2026
Lyrick|Hendrich Clahi|PH|C,A|1|3||T|ONIC PH 2023, Triple Esports 2023, Twisted Minds 2024
E2MAX|Patrick James Caidic|PH|C,A|1|4||T|Omega 2023, ONIC PH 2024, TNC 2024–26
Mahadeva|Thaddeus John Padua|PH|A|4|1||T|ONIC Arsenals 2023
Trazht|Paul Christian|PH|A|4|1||T|ONIC Arsenals 2023
Barbiechi|Daniel Buenviaje|PH|A|4|2||T|ONIC Arsenals 2023–24
Hjidoue|Mathew Rehbdrick Caballes|PH|N|1|2||T|Omega 2022–23
Scholar|Jemson Glean Ignacio|PH|A,C|1|2||T|TNC 2023–24
Goyo|Jetson Ignacio|PH|N|1|1||T|TNC 2024
Ninjakilla|Robee Bryan Pormocille|PH|N|1|2||T|TNC 2023–24
Xemy||PH|A|1|1||T|TNC 2025
Bomba|Paul Jacinto Manuel|PH|A|4|2||T|TNC x Voltes 2025–26
Tictac|Harold Francis Reyes|PH|C,N|1|4|W|T|ECHO 2022–23, TNC 2025, Team Liquid PH 2025–26
Calad||PH|N|1|3|M|T|ECHO 2023, Liquid ECHO 2024
Super Kurt|Kurt Anastacio Recto|PH|N|1|1||T|Minana EVOS 2024, Blacklist
Imbadeejay|Douglas Joseph Astibe II|PH|A,C|1|3||T|Minana EVOS 2023–24, TNC 2025
Bitoy|Christian Casten|PH|C,N|1|3||T|Minana EVOS 2023–24, AP.Bren 2026
Dran||PH|A|4|2||T|Blacklist Academy 2024–25
Giee|Karl Luigi Tercenio Barrientos|PH|C,A|3|2||S|Insilio 2024, Titan EC AR 2026
Daiki||PH|N|1|1|M|S|Team Liquid PH 2026
PSI Blades||PH|C|4|2||T|ONIC Arsenals 2023–24
Jseff||PH|C|4|1||T|ONIC Arsenals 2023
Beemo||PH|C|4|1||T|TNC x Voltes 2025
Dixxie|Dickson Tan|PH|C|4|2||T|Royal Kings 2023, RSG Ignite 2024
Marvz||PH|C|3|1||S|M7 World Championship
Behave||PH|C|3|1||S|M7 Wildcard
XinHan|Lee Kar Keat|MY|A|2|3||T|Team Rey 2024–26
JIFDEGaming|Jason Yap Chun Siu|MY|N|2|2|W|T|Selangor Red Giants 2024, Team Rey 2026
OzoraVeki|Poon Kok Sing|MY|A,N|2|4|W|T|Selangor Red Giants 2023–26
Skydreamer|Poon Kok Seong|MY|N|2|2||T|Selangor Red Giants 2023–24
Winter|Chun Chin Wee|MY|N|2|2||T|Selangor Red Giants 2025–26
Kuja||MY|A|2|1||S|TODAK 2025
Zoul||MY|N|2|1||S|TODAK 2025
Hazim|Muhammad Hazim Firdaus bin Ismail|MY|N|2|4||T|TODAK 2021–24
Saiful|Muhammad Saiful bin Aujang|MY|A,N|2|4|M|T|HomeBois 2023–24, TODAK 2024–25, Stallion SG 2025–26
SoraPayung|Muhammad Farhan bin Ibrahim|MY|C,A|2|2||S|MPL MY S15 2025, AC Esports 2026
Rexvinn||MY|N|2|1||S|MPL MY S15 2025
Naaz||MY|N|2|1||S|HomeBois 2025
Loong|Saw Kee Loong|MY|N,A|2|5||T|Team SMG 2022–24, DFYG 2024–26, AC Esports 2026
Wasabi||MY|N|2|1||T|AC Esports 2026
CC||MY|N|2|1||T|Team Rey 2025
Haru|Nur Hanis Adlan bin Adnan|MY|A|2|3||T|Team SMG 2023–24, RRQ Tora 2026
Ajim||MY|N|2|1|F|S|Team SMG 2023
ABEY|Muhammad Nabil bin Japri|MY|N|2|1||T|HomeBois 2024
Botak||MY|A,N|2|2||T|HomeBois 2024–25
AmTuah|Amirul Afandi|MY|N|2|1||T|Team HAQ 2023
Valenz|Luk Jun Yip|MY|N|2|1||T|Team HAQ 2023
KILLUA||MY|N|2|2||T|HomeBois 2022–23
PuisiTheCreator||MY|N|2|1||T|Aero Esports 2024
Pak Atan|Muhamad Nur Amin bin Ramily|MY|N|2|2||T|Team Vamos 2025–26
SqupoZ|Muhammad Zafri Che Mohd Zulkifli|MY|N|2|2|F|T|Team Vamos 2024–25
Subway|Wan Mohamad Danish Safwan bin Mohd Sakirin|MY|N|2|1||T|RRQ Tora 2026
Cr1tics||MY|N|2|1||T|Untitled 2024
Fiyy|Hafiy Imran bin Mohd Adaha|MY|A|2|1||T|Untitled 2025
Shambang|Muhammad Irfan Shah bin Idrees|MY|N|2|1||T|Untitled 2025
Antagonist|M Firmansyah Pratama Bachri|ID|N,A|2|3|M|T|HomeBois 2023–24, JP NINERS 2025
Jesven||ID|A|2|1||S|HomeBois 2025
TeemoLamon||ID|A|2|1||S|Aero Esports 2025
Backdoor|Yayan Hidayat|ID|A|2|1||T|Untitled 2025, GamesMY Kelantan
EGM|Eza Leviansyah Arifin|ID|N|2|1||T|Team HAQ 2023
Paoweeburn|Paolo Lobaton|PH|A|2|2|F|T|Team Vamos 2024–25
Zarate|Joseph Yeo|SG|N|3|1|M|T|NIP Flash 2024
Remaniscent|Remas Ker Zhen Hong|SG|N,C|3|1|M|S|Team Flash 2023
Kayzeepi|Eugene Kong|SG|C,N|3|2|M|S|Team Flash 2023, NIP 2024
Potato|Andrew Lim|SG|N|3|1||T|Bleed 2023
RUM RUM RUM|Lim Jia Kai|SG|A|3|1||T|Team SMG SG 2023
Youngin|Daryl Ng Jun Da|SG|C|3|1||T|Bleed 2023, RSG SG
Fenrir|Nashrudin bin Kamsani|SG|C|3|1||T|Team SMG SG 2022
Aeon|Ong Wei Sheng|SG|C|1|2|M|T|Team SMG SG 2023, Team Liquid PH 2026
Amoux|Muhammad Ariff Iswandi bin Johar|SG|C|1|2||T|Bigetron 2020, 4Merical 2023
Bob|Dok Phengphirak|KH|N,A|3|4||T|DG Quantum 2022, CFU Gaming 2024–26
NorthKing|Vengthong Te|KH|A|3|1||T|CFU Gaming 2024
Jin||KH|A,N|3|3||T|SeeYouSoon 2023–25
HanXie||KH|A|3|2||S|CFU Gaming 2025–26
Pjane||KH|N,A|3|2||S|MPL KH 2024–26
Tochh||KH|A,N|3|2||S|MPL KH 2025–26
Skyzy||KH|N|3|2||S|BURN x FLASH 2023–24
SeoBaby||KH|A,C|3|2||S|MPL KH 2024–25
Um Chheng Yuttika||KH|A|3|1||S|MPL KH S6
Doly||KH|A|3|2||S|MPL KH 2023–24
Naga||KH|C,A|3|3||S|MPL KH 2024–26
Indra||KH|N|3|1||S|MPL KH 2023
VK||KH|N,A|3|2||S|DG Quantum 2022, Team Max 2023
Rexxar||KH|A|3|1||S|MPL KH S8
Paragon||KH|A|3|1||S|MPL KH S8
Insan||KH|A|3|1||S|MPL KH S8
TOMMY||KH|A|3|1||S|MPL KH S8–S9
SuperRTX||KH|N,C|3|2||S|MPL KH S8–S11
Mejojo||KH|A|3|2||S|MPL KH S9–S11
LaFlamee||KH|A|3|1||S|MPL KH S10
Kheang||KH|A|3|1||S|MPL KH S10
Thanith||KH|A|3|1||S|MPL KH S10
Victor||KH|A|3|1||S|MPL KH S11
Nameless||KH|A|3|1||S|MPL KH S11
Coach V|Patric Viray|PH|A,C|3|2||S|MPL KH S9, Alter Ego CN 2026
Cattt|Chhim Vitou|KH|C|3|2||S|SeeYouSoon 2023–24
Chhay||KH|C|3|3||S|MPL KH 2023–26
Zedy||KH|C|3|1||S|MPL KH 2023
Finji||KH|C|3|1||S|MPL KH S6
TusuWii||KH|C|3|1||S|MPL KH
XEE ONN||KH|C|3|1||S|MPL KH S8
TevTev||KH|C|3|1||S|MPL KH S10
RiRith||KH|C|3|1||S|MPL KH S10
LuTu||KH|C|3|1||S|MPL KH S11
Zico||PH|C|1|2||S|Nexplay EVOS, MPL KH
Ola||PH|C|3|2||S|Team Max 2023, M7 World Championship
Jina||MM|A|3|1||T|Falcon Esports 2024
DJ|Daung Jaune|MM|A|3|1||T|Burmese Ghouls 2023
Ar Sy|Rodel Cruz|PH|C,N|3|2||T|Falcon Esports 2024, AI Esports 2026
Kalama||MM|C|3|1||S|Falcon Esports 2024
Lynn Daddy|Thet Lynn Htut|MM|C|3|3||T|Burmese Ghouls 2023, timnas Myanmar 2025–26
Sabo|Arkar Pho Min|MM|C|3|1||T|Legion Esports 2024
Nyo Chaw||MM|C|3|1||S|M6 World Championship
Alain|Sathaphone Kayavong|LA|A,C|3|2||T|Niightmare 2024
Xs0n||PH|C,A|3|2||S|Team Occupy, Niightmare 2024
Trequartista||TH|N|3|1||S|Leon Esports 2026
Moaii||VN|N|3|1||S|Legion Esports 2024
zMitch|Mitch Sato|PH|C|3|2||T|Lilgun 2023, BURN x FLASH
Booyo||MN|C|3|1||S|The MongolZ 2024
Zuzu|Khaled Zouzou|SY|N|3|1|M|T|Triple Esports 2023
Samo|Samhar Kelani|SY|N|3|1||S|Geekay 2024
Gedo||EG|N|3|1||S|MPL MENA S8
Biko||EG|A|3|1||S|MPL MENA S8
Ghost||EG|N,C|3|2||S|Geekay 2024–26
MrHappy||EG|N|3|1||S|MPL MENA 2023
Yones||EG|N|3|1||S|MPL MENA 2023
Kakashi||EG|N,C|3|1||S|Team Falcons 2026, timnas Mesir 2026
Dalyot||PH|A|3|1|M|S|Twisted Minds 2024
Crow Copycat||PH|A|3|1||S|MPL MENA 2024
Yakou|John Erwin Magno|PH|C|3|2||T|Geekay 2024, M7 World Championship
Kintsugi||EG|C|3|3||S|Geekay, EKO, timnas Mesir 2025
KAGE||EG|C|3|2||S|MPL MENA S8–S10
Nour||EG|C|3|1||S|MPL MENA S6
Dart||PH|C|3|1||S|Okami
WarBarbie||UA|C|3|1||S|MPL MENA 2023
Gemik||FR|C|1|2||S|EVOS 2019, MPL MENA 2023
Mundo||PH|C|3|1||S|Royal Kings 2023
Chapo||SA|C|3|1||S|MPL MENA 2023
Fru||PH|C|3|1||S|Royals Esports 2023
Jed||AE|C|3|1||S|Axe
Arion|Uğurcan Arslan|TR|N|3|1|M|T|S2G 2024
Akira||TR|N,C|3|1||S|MTC S7
Sigibum|Şiyar Akbulut|TR|N|3|1|M|T|Fire Flux 2023
APEX47|Furkan Akbulut|TR|N|3|1||S|Aurora TR 2025–26
CoachNoav||TR|N|3|1||S|Boostgate 2026
Badgalseph|Sacit Arslan|TR|C,N|3|3||S|Fire Flux 2023, Ulfhednar 2024, MSC 2025
Boranxcaglar||TR|N|3|1||S|MSC 2024
Ospreay|Vladimir Gonchar|RU|A,N,C|3|2||T|Ulfhednar 2024, MCC S8
Pao|Ren Paolo Villanueva|PH|A,C|3|2|M|T|Team SMG 2023, S2G 2024
demigod||TR|C|3|1|M|T|S2G 2024
Andre||TR|C|3|1||S|FUT Esports
Jewelll||TR|C|3|1||S|MTC
Tezet||ID|C|3|1||S|Boostgate 2026
Zynn||TR|C|3|1||S|MTC
Perk||TR|C|3|1||S|MTC
Nexus||TR|C|3|1||S|IDA Esports
Chalize|Wahidu Imam Nurcholis|ID|C|3|1||S|Pixel, PCIFIC
Ooops||RU|N|3|3||S|Team Spirit 2024–26
Dolsha||RU|N|3|3||S|Virtus.pro, Verso Time, CyberHero
EvilKing||RU|N|3|1||S|MCC S8
IsiGO||RU|N|3|1||S|RAKUZAN
Kerrigan||RU|N|3|1||S|Virtus.pro
HarmonySoul||RU|N|3|1||S|Team Spirit 2025
zaur egoist||RU|N|3|1||S|MSC 2025
MoNika||RU|N|3|1||S|M7 World Championship
Huskyler||UA|N|3|1||S|MSC 2024
McGregoriy|||N|3|1||S|Deus Vult 2023
Coldstar|Nikita Morozov|RU|C|3|2||T|Team Spirit 2025–26
Selfdestruct||RU|C|3|1||S|Virtus.pro
Lil|Ruslan Degtev|RU|C|3|2||T|Team Spirit 2024, RAKUZAN
Artik||BY|C|3|1||S|IESF 2025
Defender|Andrii Martynenko|UA|C|3|1||T|Umbrella Squad 2023
Flysolo|Kenneth Coloma|PH|C|3|3||T|Deus Vult 2023, M7 World Championship
Hoooky|Breno Almeida|BR|N|3|1||T|Bigetron Sons 2023
Maryana|||N|3|1||S|RRQ Akira 2023
Hadescdz||BR|N|3|1||S|Games of the Future 2025
Saka||TR|A|3|1||S|MCT Americas 2026
Cabral|Godman Campos dos Santos Cabral|BR|C|3|2||T|RRQ Akira 2023–24
Daarkness|Diego Casado|BR|C|3|1||T|Bigetron Sons 2023
El Viejo|Maximiliano Omar Aragona|AR|C|3|2|M|T|Imperio 2023, Maycam Evolve 2024
PikaDiff|Steve Tran|CA|C|3|2|M|T|TheOhioBrothers 2023, BloodThirstyKings 2024
Tsubasaa||BR|C|3|1||S|M7 World Championship
LOYAL||DO|C|3|1||S|IESF 2026
Fana||BO|C|3|1||S|IESF 2025
Spirit|Wang Jiaqi|CN|N|3|1|M|S|KeepBest Gaming 2024
Jamess|James Chen Jui-teng|TW|N,C|2|4||T|Team SMG 2021–23, Alter Ego CN 2026
Webby|Chen Jiawei|CN|C|3|2|M|T|KeepBest Gaming 2023–24
T1m3go|Gesang Jiacuo|CN|C|3|2||T|CFU Gaming 2024–26
Sasa|Lu Khai Bean|MY|C|2|2||T|DFYG 2024, RRQ Tora 2026
Sumanas||CN|C|3|1||S|M7 Wildcard
`;

export type RealPost = 'ASSISTANT' | 'ANALYST' | 'COACH';
export interface RealStaffRow {
  id: string;
  name: string;
  realName: string;
  nat: string;
  posts: RealPost[];
  /** 1 MPL ID and PH, 2 MPL MY, 3 other countries, 4 MDL and local events */
  league: number;
  years: number;
  best: '' | 'W' | 'M' | 'F' | 'D';
  sure: 'T' | 'S' | 'R';
  career: string;
}

const POST: Record<string, RealPost> = { A: 'ASSISTANT', N: 'ANALYST', C: 'COACH' };

/** Ids carry the nickname, so a row may move without breaking a save. */
export const realStaffId = (name: string): string => `RS_${name.toUpperCase().replace(/[^A-Z0-9]/g, '')}`;

export const REAL_STAFF: RealStaffRow[] = ROWS.trim()
  .split('\n')
  .map((line) => {
    const [name, realName, nat, posts, league, years, best, sure, career] = line.split('|');
    return { id: realStaffId(name), name, realName, nat, posts: posts.split(',').map((x) => POST[x]), league: Number(league), years: Number(years), best: best as RealStaffRow['best'], sure: sure as RealStaffRow['sure'], career };
  });

/** Head coaches of the coach list (data/rosters.ts) who are in the same research. They exist once, under that id. */
export const COACH_CAREERS: Record<string, { realName: string; nat: string; career: string }> = {
  c_kdot: { realName: 'Rachmat Firmansyach', nat: 'ID', career: 'Bigetron Academy, Bigetron 2026' },
  c_ynot: { realName: '', nat: '', career: 'NAVI 2026' },
  c_honjaw: { realName: 'Indra Wijaya', nat: 'ID', career: 'Team Liquid Academy ID, Team Liquid ID 2026' },
  c_xepher: { realName: '', nat: '', career: 'Alter Ego 2025–26' },
  c_cw: { realName: 'Calvin Winata', nat: 'ID', career: 'ONIC 2025–26' },
  c_aldo: { realName: 'Ronaldo Aditya Lieberth', nat: 'ID', career: 'ONIC 2021–22, Bigetron 2023, Alter Ego 2024, NAVI 2025, EVOS 2026' },
  c_right: { realName: 'Jaypee Felipe Lugtu', nat: 'PH', career: 'TNC 2023, Dewa United 2025–26' },
  c_adi: { realName: 'Adi Syofian Asyauri', nat: 'ID', career: 'RRQ 2022, ONIC 2023–25, RRQ 2026' },
  c_erpang: { realName: 'Ervan Pratama Hasan', nat: 'ID', career: 'ONIC Prime 2023, Geek Fam 2023, Bigetron 2025–26, Geek Fam ID 2026' },
  c_yeb: { realName: 'Paul Denver Lintag Miranda', nat: 'PH', career: 'ONIC 2022–24, ONIC 2026' },
  c_zeys: { realName: 'Bjorn Ong', nat: 'SG', career: 'EVOS 2019–20, timnas Indonesia' },
  c_khezcute: { realName: 'Alfi Syahrin Nelphyana', nat: 'ID', career: 'Bigetron, RRQ 2024–26' },
  c_bam: { realName: '', nat: '', career: '' },
  c_saint: { realName: 'Doly Van Pelo Sihotang', nat: 'ID', career: 'Team Liquid ID 2024–25, Team Rey 2026' },
  c_james: { realName: '', nat: '', career: '' },
  c_nasiuduk: { realName: '', nat: '', career: '' }
};

/** Who really sat beside the head coach in Season 18. Posts without a name in the sources are filled from the list. */
export const REAL_S18_STAFF: Record<string, Partial<Record<'ASSISTANT' | 'ANALYST', string>>> = {
  BTR: { ASSISTANT: 'Rubenhood', ANALYST: 'Her' },
  NAVI: { ASSISTANT: 'Jacklee', ANALYST: 'H a n' },
  TLID: { ASSISTANT: 'Pahlevi', ANALYST: 'Facehugger' },
  AE: { ASSISTANT: 'Styx' },
  ONIC: { ASSISTANT: 'Baloyskie' },
  EVOS: { ANALYST: 'SamoHt' },
  DEWA: { ASSISTANT: 'Link', ANALYST: 'Laufeyson' },
  RRQ: { ASSISTANT: 'Caleb' },
  GEEK: { ASSISTANT: 'Vivy' }
};
