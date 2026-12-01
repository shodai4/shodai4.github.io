/* =========================================================
   激アツ文字メーカー — app.js
   完全ブラウザ完結 / 外部APIなし
========================================================= */
(function () {
"use strict";

/* ---------------- utils ---------------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEG = Math.PI / 180;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function cv2d(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/* ---------------- color ---------------- */
function hx(s) {
  if (Array.isArray(s)) return s;
  s = String(s).trim();
  if (s[0] === "#") s = s.slice(1);
  if (s.length === 3) s = s.split("").map(x => x + x).join("");
  return [parseInt(s.slice(0, 2), 16 || 0), parseInt(s.slice(2, 4), 16 || 0), parseInt(s.slice(4, 6), 16 || 0)];
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const light = (c, t) => mix(c, [255, 255, 255], t);
const dark = (c, t) => mix(c, [0, 0, 0], t);
const rgba = (c, a) => "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")";
const rgb = (c) => "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")";
const hex = (c) => "#" + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");

/* ---------------- constants ---------------- */
const SIZES = {
  stamp: { w: 370, h: 320 },
  anim:  { w: 320, h: 270 },
  hd:    { w: 1280, h: 720 },
  sq:    { w: 1000, h: 1000 }
};

const REST_T = 0.86;
const restOf = (o) => (o && o.motion && o.motion !== "static") ? (o.motion === "story" ? 0.46 : REST_T) : 0;

/* 同梱フォント（SIL OFL・日本語サブセット）。ネット接続なしでも必ずこの見た目で描く */
const FONTS = {
  reggae: { name: "パチンコ勢い", family: '"PKReggae","Reggae One","Hiragino Kaku Gothic StdN","Hiragino Sans","Yu Gothic",Meiryo,"Noto Sans JP",sans-serif', weight: 400, bolden: 0.006, file: "fonts/ReggaeOne-Regular.woff2", ow: 0.82 },
  dela:   { name: "超極太",       family: '"PKDela","Dela Gothic One","Hiragino Sans","Yu Gothic",Meiryo,"Noto Sans JP",sans-serif', weight: 400, bolden: 0.004, file: "fonts/DelaGothicOne-Regular.woff2" },
  mochi:  { name: "極太ポップ",   family: '"PKMochi","Mochiy Pop One","Hiragino Maru Gothic ProN","Yu Gothic",Meiryo,sans-serif', weight: 400, bolden: 0.006, file: "fonts/MochiyPopOne-Regular.woff2" },
  rock:   { name: "ラウンド筆",   family: '"PKRock","RocknRoll One","Hiragino Maru Gothic ProN","Yu Gothic",Meiryo,sans-serif', weight: 400, bolden: 0.006, file: "fonts/RocknRollOne-Regular.woff2", ow: 0.85 },
  kaisei: { name: "筆文字",       family: '"PKaisei","Kaisei Tokumin","Hiragino Mincho ProN","Yu Mincho",serif', weight: 800, bolden: 0.004, file: "fonts/KaiseiTokumin-ExtraBold.woff2" },
  noto:   { name: "極太ゴシック", family: '"Noto Sans JP","Hiragino Sans","Yu Gothic",Meiryo,sans-serif', weight: 900, bolden: 0.010, file: "" }
};
const DEFAULT_FONT = "reggae";

/* ---- 多言語フォールバック ----
  アラビア語=Cairo Black / 韓国語=Black Han Sans / 中国語=Noto Sans SC Black（すべて SIL OFL・サブセット同梱）。
  日本語書体の「後ろ」にだけ差し込むので、和文・英数字の見た目は一切変わらない。
  （日本語書体が先にヒットするため、和文がこのチェーンまで落ちることはない） */
const MULTI_FAMILY = '"PKCairo","PKHan","PKSC"';
Object.keys(FONTS).forEach(k => {
  const F = FONTS[k];
  F.family = String(F.family).replace(/,\s*(sans-serif|serif)\s*$/, "," + MULTI_FAMILY + ",$1");
});
/* 事前に読む多言語フォント（アラビア語・韓国語は軽いので確実に読み切る。
   中国語のNoto Sans SCは1.3MBあるので、必要になった時だけブラウザに読ませる） */
const RE_KANA_ALL  = /[\u3040-\u30FF\u31F0-\u31FF]/;
const RE_HAN_ALL   = /[\u3005\u3006\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const MULTI_FONTS = [
  { fam: "PKCairo", re: /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/ },
  { fam: "PKHan",   re: /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/ },
  /* 中国語のNoto Sans SCは1.3MB。中国語とみなした行のときだけ読む */
  { fam: "PKSC",    re: RE_HAN_ALL, exclude: RE_KANA_ALL, only: isZhLine }
];

/* 中国語フォント（Noto Sans SC Black）を先頭に使う行かどうかの判定用。
   「GB2312＋Big5常用字のうち、同梱の日本語書体に入っていない字」の一覧（3,915字）。
   これが1文字でも入っていて、かな・ハングルを含まない行だけを中国語とみなす
   （優勝・感謝のような漢字だけの日本語は日本語書体のまま） */
const ZH_ONLY_CHARS = [
  "丌专业丛东丝丟丢两严丧丨丫丬丰临为丽举乇么义乌乐乒乓乔乜习乡书乩买亍亏亓亚产亩亲亵亻亿仃仅仉仑仓仡仨仪仫们仳仵份仿伋伕众优伙伛伞伟传伢伤伥伦伧伪伫伲佈佔佘佟你佣佤佥佧佬佴佺佾侄侉侔侗侣侥侦侧侨侩侪侬侷俅俏俜俞俠俦俨俩俪俭俱倀倌倘倜倮债值倾偌偎偭偯偷偺偻偾偿傈傖傢傣傥傧储傩傯傺傻僇僎僦僩僬僱僳儅儆儇儈儋儐儳儸兑兕兖兗內兰关兴兹养兽冁冈军农冯冻冼净凇减凑凤凫凯凳击凼凿刁刂刍划刖刘则刚创删刨别刭刽刿剀剁剂剎剐剑剜剝剡剧剷劁劂劊劐劓劝办务劢动劲劳劻势勋勐勖勛勰勻匀匦匮匾华协单卖卟卡卢卣卤卧卫卹卺厅历厉压厌厍厕厝厢厣厲县叁发变叠另叵叹叻叼叽吆吒吓吕吖吗吞吡吣吧吨启吱吲吳吴吵呃呋呐呒呓呔呕呖呗员呙呛呜呢呤呦呲呸咂咔咕咖咙咚咛咝咣咦咧咩咪咭咱咴咻咿哆哌响哎哏哐哑哒哓哔哕哗哙哚哜哝哞哟哧哪哳哼哿唁唉唑唛唠唢唣唤唧唪唬唰唷唼唿啁啃啉啊啐啕啞啟啡啤啥啦啧啪啬啭啮啵啶啷啸喁喂喈喏喑喔喱喲喳喵喷喹喻喽喾嗆嗉嗌嗍嗎嗑嗒嗓嗖嗝嗡嗥嗦嗨嗪嗫嗬嗯嗲嗳嗵嗶嘀嘁嘈嘌嘍嘎嘏嘐嘞嘟嘣嘤嘧嘬嘭嘮嘰嘹嘻嘿噍噓噔噗噘噙噜噢噥噩噯噱噶噹噻噼嚅嚎嚐嚓嚕嚣嚨嚯嚷囉囊囌囔囝囟囡团囤囪囫园囱围囵图圆圊圣圩圪圬圮圯圳圹场圾坌坍块坚坛坜坝坞坟坠坨坫坭坯坳坶坷坻坼垃垄垅垆垌垒垛垡垦垧垩垫垭垮垲垴垸埂埏埕埘埙埚埝埤埭埯埸埽堇堉堍堑堞堠塄塌塍塥塬塭塽墀墁墉墊墒墙墚增墦墩墼壎壢壩壳壶处备复夔够夠夤夯头夹夺夼奁奂奋奖奭奶她妆妇妈妒妗妞妤妩妪妫妮妯妳姅",
  "姊姍姒姗姘姝姣姬姹娄娅娆娇娈娌娓娛娣娱娲娴婊婕婧婴婵婶婷婺媧媪媲媳媵媸嫒嫔嫘嫜嫠嫫嫱嫵嬈嬗嬝嬤嬴嬷嬸孓孙孢孪孬孽孿宁宄宓实宠审宪宫宽宾寬对寻导尔尕尘尜尝尥尧尬尴尷层屉屘屙屜屝屢屣屦屨屺屿岁岂岈岍岖岗岘岙岚岛岜岢岣岭岵岽岿峁峄峋峒峤峥峦峴崁崂崃崆崞崤崦崧崭崮崴崽崾嵇嵊嵘嵛嵝嵫嵴嶔嶙嶸巅巔巢巩巯币帅师帏帐帔帕帘帜帟带帧帮帱帻帼幂幛幞幫庀庆庋庐庑库应庙庞废庥庳庹庾廄廑廒廪开异弈弒张弪弹强彀彆彐归录彘彤彥彻徉徕徜徬徵德忄忆忉忏忐忑忒忡忧忪忭忮忾怀态怂怃怄怅怆怊怍怔怵总怼怿恝恧恳恶恸恹恺恻恼恽恿悅悝您悫悬悭悯悱悻惊惋惕惝惦惩惫惬惭惮惯愒愜愠愣愤愦愫愷慑慼憋憝憨憷懂懑懒懔懵戆戋戏戕戗战戢戤戥戬戶户戽戾扃扌扑扒扔扦执扩扪扫扬扭扯扰扳抆抚抟抠抡抢护报抨抿拄拋拎拖拚拟拢拣拥拦拧拨择拴拼拽挎挖挚挛挝挞挠挡挢挣挤挥挪挲挹捂捃捅捆捋捎捞损捡换捣捭捱掂掄掇掊掐掙掭掮掰掳掷掸掺掼揍揎揞揠揪揭揲揸揹揽揿搀搁搂搅搋搌搐搔搛搞搠搡搪搽搿摁摄摅摆摇摈摊摑摒摔摞摟摭摹摻撂撄撅撇撐撑撖撙撢撬撳撵撷撸撺撾撿擀擄擊擋擎擐擗擞擤擭擰擷擻攆攉攏攒攔攙攥攮敉敌敔敛敫斋斓斕斩旎旖旮旯旰时旷昀昕昙昝昤昱显晅晌晓晔晕晖晗晚晡晷晾暂暌暍暧暨暱曆曛曬朊朐术朵杀杂权杈杌杗杨杩极构枓枘枞枣枥枧枨枪枫枭枰枵柃柒柙柜柠查柰柽栀栅标栈栉栊栋栌栎栏树栘栝栳样栾桄桅桉桊桌桕桠桡桢桤桥桦桨桩桫梂梆梡检棂棰棱棵棻棼椐椟椠椤椭楂楗楛楣楦楨楱榀榄榆榇榈榉榍榘榣榦",
  "榨榫榭榷槔槛槟槠槳樁樑樘樨樯樱樾橐橛橥橫橱橹橼橾檑檔檩檫檯櫝櫥櫬欐欢欤歆歜步歧歲歷歼殁殂殇殒殓殚殛殡殮毁毂每毕毖毗毙毚毡毪毵毹毽氅氆氇氍氐氕氖氘氙氚氟氡氢氦氧氨氩氪氫氬氮氯氰氲氳氵氽汆汇汉汊汍汔汙汛汜污汤汩汴汶汹沅沆沉沏沔沘沟沣沤沥沦沧沩沪沬沭沲泐泔泖泜泞泠泫泮泵泶泷泸泺泻泼泽泾洁洄洇洎洚洧洮洱洹洼浃浆浇浈浊测浍济浏浑浒浓浔浞浠浥浯浼涂涇涉涊涑涔涝涞涟涠涡涣涤润涧涨涩涪涫涮涿淄淖淚淝淠淼渌渍渎渐渑渔渖渗渲渴湄湓湔湣湩溃溅溆溉溧溫溱溴溻溼滁滇滏滗滚滟滠满滢滤滥滦滨滩滹漤漩漪漭漯漳漶潆潇潋潍潑潞潠潢潲澈澉澌澍澜澠澦澧澴澶濉濑濒濞濩濰瀆瀣瀨瀵瀹灏灞灤灬灭灵灶灾灿炀炅炔炕炖炜炝炤炫炱炷炻炼炽烀烁烂烃烊烘烛烤烦烧烨烩烫烬热烯烷焊焐焓焕焖焘焯焰焱煅煆煊煜煞煨煲煳煸煺熒熘熠熳熵燄燙燜燴燸燾爝爱爷爸爹牍牖牠牦牮牯牵牺牿犄犊犋犍犏犛犟犭犰犴犷犸狀狁狈狍狞狨狮狯狰狱狲狳狴狺狻猁猃猎猓猕猙猞猡猢猬猱猸猹獍獐獒獠獬獭獯獷獾玀玆玎玑玛玟玢玥玨玫玮环现玷玺珉珏珐珑珙珧珩珲琊琍琏琐琚琛琦琨琪琬琮琯琰琼瑗瑭瑷璀璁璇璎璐璘璜璟璣璦璨璩璺璿瓒瓖瓚瓞瓤瓯瓴瓿甏甙產甩甭甯电甽甾畀畅畈畎畲畹疃疒疖疗疙疟疠疡疢疤疬疮疯疰疴痄痈痉痖痠痤痦痧痨痪痫痱痹瘀瘃瘅瘊瘌瘐瘓瘕瘗瘘瘙瘛瘥瘦瘩瘪瘫瘭瘳瘵瘸瘺瘼瘾瘿癀癃癍癔癞癟癣癥癫癮癯癱皂皑皤皱皲盅盎盏盐监盔盘盯盱盹盼眍眙眚眢眨眭眯眵眶眾睁睃睏睐睑睜睞睢睪睬睽瞀瞄瞅瞇瞌瞍瞒瞟瞢瞧瞩瞪瞵矓矫矬",
  "矶矸矽矾矿砀码砉砍砑砖砗砘砚砜砝砟砣砩砬砭砰砷砸砹砻砼砾础硃硇硌硎硐硒硕硖硗硪硭确硷硿碉碘碛碜碟碡碥碰碱碲碳碴碹磉磕磙磲磷磺礅礓礞礤礴礻祆祛祜祧祯祸禚禱离秃秆秈种秫秭积秸秽稂稃稅稆稞稣稳稹穋穌穑穠穷穸窀窆窍窑窜窝窠窥窦窨窬窭窳竖竞竽笃笔笕笤笪笫笮笱笸笺笼笾筇筘筚筛筠筢筲筷筹筻签简箄箅箐箠箢箦箧箨箩箫箬篑篓篙篚篛篡篪篮篱篼篾簋簌簏簖簞簦籁籣籮籲籴类籼籽粑粜粝粞粪粵粼糁糇糈糌糍糕糗糙糝糨糰紇紉紧紱紼絀絕絰絷綁綑綞綠綦緙緣緹縈縐縑縝縯縴縿繅繇繈繒繡繫繳纟纠纡红纣纤纥约级纨纩纪纫纬纭纯纰纱纲纳纵纶纷纸纹纺纽纾线绀绁绂练组绅细织终绉绊绋绌绍绎经绐绑绒结绔绕绗绘给绚绛络绝绞统绠绡绢绣绥绦继绨绩绪绫续绮绯绰绱绲绳维绵绶绷绸绺绻综绽绾绿缀缁缂缃缄缅缆缇缈缉缋缌缍缎缏缑缒缓缔缕编缗缘缙缚缛缜缝缟缠缡缢缣缤缥缦缧缨缩缪缫缬缭缮缯缰缱缲缳缴缵缽罂罄罈罗罚罡罢罱罴罾羁羋羟羡羧羰羼羿翎翘翟翥翮翱耍耑耔耖耠耢耥耦耧耩耪耱耵耷耸聂聃聋职聍联聩聪聱肀肃肜肟肠肤肫肮肷肼肽肾肿胀胁胂胍胗胜胧胨胩胪胫胬胭胰胲胳胶胺脍脎脏脐脑脒脓脔脖脘脞脤脫脬脰脲脶脸腈腊腌腙腚腠腧腩腭腳腻腼腽腾膑膘膛膦膪膻臁臃臊臌臏臢臬舀舄舆舔舡舢舣舨舭舯舰舱舴舻舾艄艉艋艏艰艳艴艹艺艽艿节芄芈芊芎芏芑芗芘芜芡芣芤芨芩芪芮芰芴芷芾苁苄苇苈苊苋苌苍苎苏苕苘苠苤苯苷茁茇茈茌茏茑茔茕茚茛茧茬茭茳茺茼荃荆荇荑荔荚荛荜荞荟荠荡荣荤荥荦荧荨荩荪荫荬荭荮药荸荽莆莒莘莛",
  "莜莧莩莰莲莳莴莶获莸莹莺莼菀菇菏菔菝菡菥菪菸菹萁萆萊萏萑萘萜萝萤营萦萧萨葑葙葚葜葳葶葸蒇蒈蒉蒌蒎蒗蒞蒯蒴蒺蒽蓀蓓蓝蓟蓠蓣蓥蓦蓰蔌蔣蔥蔫蔷蔸蔹蔺蔻蔼蕖蕙蕞蕤蕲蕴蕹蕺蕻薅薏薰薷藓藿蘅蘑蘧蘩蘸蘼虏虑虛虢虬虮虺虼虽虾虿蚀蚁蚂蚍蚜蚝蚧蚨蚬蚱蚴蚵蚺蛀蛊蛏蛐蛑蛘蛰蛱蛲蛳蛴蜇蜓蜕蜗蜞蜡蜢蜣蜮蜱蜾蝇蝈蝤蝥蝰蝻蝼蝽蝾螃螅螈螋螓螗螞螨螬螭螵蟈蟊蟑蟓蟛蟥蟪蟬蟮蠃蠊蠓蠔蠛蠟蠲蠼衅衔衤补衩衬衮衹袄袅袜袭袼裆裉裊裎裒裢裣裤裥裯裰裱褕褙褚褛褡褰褲褴褽襬襻覜见观规觅视觇览觉觊觋觌觎觏觐觑觔觖觞觥觫觯觳觼訇訏訑訕訢訾詖詨詹詻誊誧說誶諉諶諼謊譆譙讜讠计订讣认讥讦讧讨让讪讫训议讯记讲讳讴讵讶讷许讹论讼讽设访诀证诂诃评诅识诈诉诊诋诌词诎诏译诒诓诔试诖诗诘诙诚诛诜话诞诟诠诡询诣诤该详诧诨诩诫诬语诮误诰诱诲诳说诵诶请诸诹诺读诼诽课诿谀谁谂调谄谅谆谇谈谊谋谌谍谎谏谐谑谒谓谔谕谖谗谘谙谚谛谜谝谟谠谡谢谣谤谥谦谧谨谩谪谫谬谭谮谯谰谱谲谳谴谵谶豇豉豔豭豳貓賅賒賡賬賴賸贗贛贝贞负贡财责贤败账货质贩贪贫贬购贮贯贰贱贲贳贴贵贶贷贸费贺贻贼贽贾贿赀赁赂赃资赅赆赇赈赉赊赋赌赍赎赏赐赓赔赕赖赘赙赚赛赜赝赞赠赡赢赣赵赶趄趋趑趔趕趟趱趴趵趸趼趿跃跄跆跎跑跗跞跤跦跬跷跸跹跺跻跽踅踌踔踡踢踣踩踫踬踮踯踱踹踺踽蹀蹁蹋蹑蹒蹦蹩蹬蹭蹯蹰蹺蹿躂躉躏躐躜躞躲躺軀軎軏軔輞輥轔车轧轨轩轫转轭轮软轰轱轲轳轴轵轶轷轸轹轺轻轼载轾轿辁辂较辄辅辆辇辈辉辊辋辍辎辏辐辑输辔辕辖辗",
  "辘辙辚辦辩辫辶边辽达迁迆过迈运迓迕还这进远违连迟迤迨迮迳适逄选逊递逛逦逭逯逻遄遗遛遝遢遴邈邋邐邓邕邗邙邛邝邡邢邬邮邰邳邴邶邹邺邻邾郃郄郅郇郏郐郑郓郗郜郝郦郧郫郯郴郸郾鄄鄉鄗鄘鄞鄢鄣鄧鄯鄱鄴鄹酃酆酈酏酐酗酚酝酞酡酤酮酯酰酱酴酶酹酽酾酿醃醅醌醑醚醛醞醣醬醭醮醱釅释釗釙釩釭鈇鈉鈐鈣鈸鈹鈽鈾鉀鉍鉑鉴鉸鉻鉼銎銨銬銮銲銳銻銼鋁鋅鋇鋈鋰錄錕錡錳錶錾鍊鍚鍥鍪鍰鎂鎊鎏鎘鎢鎳鏊鏍鏜鏟鏢鏽鐮鐲鐳鐾鑣鑤鑫鑲钅钆钇针钉钊钋钌钍钎钏钐钒钓钔钕钗钙钚钛钜钝钞钟钠钡钢钣钤钥钦钧钨钩钪钫钬钭钮钯钰钱钲钳钴钵钶钷钸钹钺钻钼钽钾钿铀铁铂铃铄铅铆铈铉铊铋铌铍铎铐铑铒铕铖铗铘铙铛铜铝铞铟铠铡铢铣铤铥铧铨铩铪铫铬铭铮铯铰铱铲铳铴铵银铷铸铹铺铼铽链铿销锁锂锃锄锅锆锇锈锉锊锋锌锍锎锏锐锑锒锓锔锕锖锗锘错锚锛锝锞锟锡锢锣锤锥锦锨锩锪锫锬锭键锯锰锱锲锴锵锶锷锸锹锺锻锼锾锿镀镁镂镄镅镆镇镉镊镌镍镎镏镐镑镒镓镔镖镗镘镙镛镜镝镞镟镡镢镣镤镥镦镧镨镩镪镫镬镭镯镰镱镲镳镶长閎閒閡閩閱闆闈闋闐门闩闪闫闭问闯闰闱闲闳间闵闶闷闸闹闺闻闼闽闾阀阁阂阃阄阅阆阈阉阊阋阌阍阎阏阐阑阒阔阕阖阗阙阚阝队阢阬阱阳阴阵阶阼阽际陆陇陈陉陔陕陘陡陧陨险陴隄隐隳隽难雊雏雒雞雠雩雯雳雾霁霉霭靓靛靥靳靶鞑鞒鞔鞯鞲韁韉韌韦韧韩韪韫韬韹頊頜頫頰頹顓顥页顶顷顸项顺须顼顽顾顿颀颁颂颃预颅领颇颈颉颊颌颍颏颐频颓颔颖颗题颚颛颜额颞颟颠颡颢颤颥颦颧颳颺颼风飑飒飓飕飘飙飚飞飧飨飪餍餚餛餵餿",
  "饔饜饞饣饥饧饨饩饪饫饬饭饮饯饰饱饲饴饵饶饷饺饼饽饿馀馁馄馅馆馇馈馊馋馍馏馐馑馒馓馔馕馱駙騖騵马驭驮驯驰驱驳驴驵驶驷驸驹驺驻驼驽驾驿骀骁骂骄骅骆骇骈骊骋验骏骐骑骒骓骖骗骘骚骛骜骝骞骟骠骡骢骣骤骥骧骯骱骶骷骺髁髂髅髋髌髒髖髡髹鬃鬈鬍鬏鬓魇魈魉魷鯈鯧鯽鰱鱉鱔鱖鱟鱷鱼鱿鲁鲂鲅鲆鲇鲈鲋鲍鲎鲐鲑鲒鲔鲕鲚鲛鲜鲞鲟鲠鲡鲢鲣鲤鲥鲦鲧鲨鲩鲫鲭鲮鲰鲱鲲鲳鲴鲵鲶鲷鲸鲺鲻鲼鲽鳃鳄鳅鳆鳇鳊鳋鳌鳍鳎鳏鳐鳓鳔鳕鳖鳗鳘鳙鳜鳝鳞鳟鳢鵪鷗鷥鸟鸠鸡鸢鸣鸥鸦鸨鸩鸪鸫鸬鸭鸯鸱鸲鸳鸵鸶鸷鸸鸹鸺鸽鸾鸿鹁鹂鹃鹄鹅鹆鹇鹈鹉鹊鹋鹌鹎鹏鹑鹕鹗鹘鹚鹛鹜鹞鹣鹤鹦鹧鹨鹩鹪鹫鹬鹭鹰鹱鹳鹼鹾麂麇麴麵麽黃黉黑黟黢黧黩黪黾鼋鼍鼐鼗鼙鼢鼯鼴鼷鼹鼽齄齐齑齜齿龀龃龄龅龆龇龈龉龊龋龌龐龔龙龚龛龟￠￡"
].join("");
const ZH_ONLY_SET = new Set(Array.from(ZH_ONLY_CHARS));

/* 中国語とみなす行か（かな・ハングルを含まず、日本語書体にない常用漢字を含む） */
function isZhLine(t) {
  const s = String(t || "");
  if (RE_KANA_ALL.test(s) || /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/.test(s)) return false;
  const chars = Array.from(s);
  for (let i = 0; i < chars.length; i++) if (ZH_ONLY_SET.has(chars[i])) return true;
  return false;
}
/* 行に使うフォントファミリ。中国語の行だけ同梱のNoto Sans SC Blackを先頭に出す
   （選んでいる日本語書体はそのまま後ろに残すので、和文が混ざっても崩れない） */
function familyForLine(text, F) {
  return isZhLine(text) ? '"PKSC",' + F.family : F.family;
}

const MULTI_LOADED = {};
async function ensureMulti(text) {
  const t = String(text || "");
  let changed = false;
  for (let i = 0; i < MULTI_FONTS.length; i++) {
    const m = MULTI_FONTS[i];
    if (!m.re.test(t) || MULTI_LOADED[m.fam]) continue;
    if (m.exclude && m.exclude.test(t)) continue;
    if (m.only && !m.only(t)) continue;
    const spec = '900 120px "' + m.fam + '"';
    try { await document.fonts.load(spec, t); } catch (e) {}
    let ok = false;
    try { ok = document.fonts.check(spec, t); } catch (e) { ok = false; }
    if (ok) { MULTI_LOADED[m.fam] = true; changed = true; }
  }
  return changed;
}

/* ---- フォント読み込み（document.fonts で完了を待ってから描画する） ---- */
const FONT_LOADED = {};
function famOf(F) { return F.family.split(",")[0].replace(/["']/g, "").trim(); }
function specOf(F, px) { return F.weight + " " + (px || 120) + "px \"" + famOf(F) + "\""; }
function fontIsLoaded(key) {
  const F = FONTS[key] || FONTS[DEFAULT_FONT];
  if (!F.file) return true;
  return !!FONT_LOADED[famOf(F)];
}
async function ensureFont(key, text) {
  const F = FONTS[key] || FONTS[DEFAULT_FONT];
  if (!F.file) return true;
  const fam = famOf(F);
  if (FONT_LOADED[fam]) return true;
  const chk = String(text || "") || "あ漢ア激!";
  try { await document.fonts.load(specOf(F), chk); } catch (e) {}
  let ok = false;
  try { ok = document.fonts.check(specOf(F), chk); } catch (e) { ok = false; }
  if (ok) FONT_LOADED[fam] = true;
  return ok;
}

const LETTER = -0.035;

/* パチンコ実機の7図柄・金保留・激アツカットインの色味に寄せる。
   top=金属の明部（純色） / bottom=濃い中間色 / deep=最暗部 / hl=白銀ハイライト
   rim=内側の金属リム / outer=黒フチ / effect=発光色 */
const STYLE_PRESETS = {
  gold:    { name: "ゴールド",   top: "#ffe400", bottom: "#ff6a00", deep: "#4a0a00", hl: "#fffbe0", rim: "#fff04a", outer: "#1a0400", effect: "#ffae00" },
  rainbow: { name: "レインボー", top: "#ffee00", bottom: "#c800ff", deep: "#26003f", hl: "#ffffff", rim: "#ffffff", outer: "#14002a", effect: "#e000ff", rainbow: true },
  red:     { name: "灼熱",       top: "#ffa800", bottom: "#d00000", deep: "#380000", hl: "#fff0b8", rim: "#ffe000", outer: "#180000", effect: "#ff1e00" },
  blue:    { name: "サイバー",   top: "#6ff2ff", bottom: "#0a3ce0", deep: "#00104a", hl: "#eafeff", rim: "#00e8ff", outer: "#000a24", effect: "#00a4ff" },
  purple:  { name: "プレミア",   top: "#e86bff", bottom: "#7a00d8", deep: "#24003c", hl: "#fff0ff", rim: "#ffe400", outer: "#0e001c", effect: "#d000ff" },
  green:   { name: "エメラルド", top: "#b0ff5a", bottom: "#00a42c", deep: "#00300e", hl: "#f0ffe0", rim: "#fff23c", outer: "#001206", effect: "#00ff4c" },
  zencho:  { name: "5000兆円風", lines: [
    { top: "#ff4a24", bottom: "#c00000", deep: "#300000", hl: "#ffdcc0", rim: "#ffe27a", outer: "#1a0000", effect: "#ff3600" },
    { top: "#ffffff", bottom: "#aebdd2", deep: "#1e2c3c", hl: "#ffffff", rim: "#ffffff", outer: "#080f18", effect: "#9fe4ff" }
  ] },
  hyouka:  { name: "絶望アイス", top: "#ffffff", bottom: "#0088d0", deep: "#001e3c", hl: "#eafeff", rim: "#78f2ff", outer: "#000a18", effect: "#00ccff" }
};

const FX_DEF = [
  { key: "thunder", emoji: "⚡", name: "稲妻" },
  { key: "focus",   emoji: "💥", name: "集中線" },
  { key: "sparkle", emoji: "✨", name: "キラキラ閃光" },
  { key: "flame",   emoji: "🔥", name: "炎オーラ" },
  { key: "halo",    emoji: "☀️", name: "後光" },
  { key: "shock",   emoji: "💨", name: "衝撃波" },
  { key: "coins",   emoji: "🪙", name: "金貨・紙吹雪" },
  { key: "ice",     emoji: "🧊", name: "氷の破片" }
];

const FX_SETS = {
  ougon:   { thunder: 70, focus: 85, sparkle: 65, halo: 60, flame: 0,  shock: 45, coins: 35, ice: 0 },
  rainbow: { thunder: 65, focus: 75, sparkle: 90, halo: 75, flame: 0,  shock: 50, coins: 55, ice: 0 },
  simple:  { thunder: 0,  focus: 0,  sparkle: 85, halo: 0,  flame: 0,  shock: 0,  coins: 0,  ice: 0 },
  all:     { thunder: 90, focus: 95, sparkle: 95, halo: 85, flame: 80, shock: 75, coins: 80, ice: 45 },
  dautsu:  { thunder: 40, focus: 70, sparkle: 90, halo: 80, flame: 0,  shock: 55, coins: 95, ice: 0 },
  ice:     { thunder: 0,  focus: 35, sparkle: 70, halo: 45, flame: 0,  shock: 45, coins: 0,  ice: 95 }
};

const MOTION_DEF = [
  { key: "story",   emoji: "🎰", name: "大当りSTORY" },
  { key: "static",  emoji: "■", name: "静止" },
  { key: "cutin",   emoji: "⚡", name: "カットイン" },
  { key: "spin3d",  emoji: "🌀", name: "3D回転" },
  { key: "zoom",    emoji: "🔍", name: "ズーム" },
  { key: "shake",   emoji: "💥", name: "激震" },
  { key: "sparkle", emoji: "✨", name: "キラッと" },
  { key: "fire",    emoji: "🔥", name: "炎上" },
  { key: "rainbow", emoji: "🌈", name: "レインボー" }
];

/* ---------------- state ---------------- */
const DEFAULT_FX = {
  thunder: { on: true,  s: 70 },
  focus:   { on: true,  s: 82 },
  sparkle: { on: true,  s: 70 },
  flame:   { on: false, s: 62 },
  halo:    { on: true,  s: 60 },
  shock:   { on: true,  s: 45 },
  coins:   { on: false, s: 70 },
  ice:     { on: false, s: 60 }
};

const state = {
  tab: "single",
  view: "stamp",
  playing: true,
  text: "激アツ",
  style: "gold",
  colorOver: { top: "", bottom: "", rim: "", outer: "", effect: "" },
  font: "reggae",
  jump: 65,
  border: 1.0,
  slant: 55,
  angle: 105,
  depth: 46,
  size: "stamp",
  motion: "cutin",
  bg: "white",
  guide: true,
  effects: JSON.parse(JSON.stringify(DEFAULT_FX)),
  seed: 4821,
  dur: 2,
  fps: 12,
  loops: 2,
  tsv: "",
  autoRotate: true,
  bDur: 2, bFps: 10, bLoops: 2,
  withLine: true,
  mainIdx: 1,
  talkBg: "talk",
  activeIdx: 0
};

const LSKEY = "pachinko-text-maker-v2";
try {
  const raw = localStorage.getItem(LSKEY);
  if (raw) {
    const s = JSON.parse(raw);
    Object.assign(state, s);
    state.effects = Object.assign(JSON.parse(JSON.stringify(DEFAULT_FX)), s.effects || {});
    state.colorOver = Object.assign({ top: "", bottom: "", rim: "", outer: "", effect: "" }, s.colorOver || {});
  }
} catch (e) {}
/* 旧保存データの補正 */
if (!FONTS[state.font]) state.font = DEFAULT_FONT;
if (state.jump === undefined) state.jump = 65;
if (!STYLE_PRESETS[state.style]) state.style = "gold";
FX_DEF.forEach(f => { if (!state.effects[f.key]) state.effects[f.key] = { on: false, s: 60 }; });
function save() { try { localStorage.setItem(LSKEY, JSON.stringify(state)); } catch (e) {} }

/* =========================================================
   palette
========================================================= */
/* 原色7色（パステル禁止・目がチカチカする純色） */
const RAINBOW7 = ["#ff0022", "#ff7700", "#ffee00", "#00ee33", "#00b4ff", "#2233ff", "#d000ff"];

function linePreset(o, li) {
  const p = STYLE_PRESETS[o.style] || STYLE_PRESETS.gold;
  if (p.lines && p.lines.length) return p.lines[Math.min(li || 0, p.lines.length - 1)];
  return p;
}
function makePalette(o, li) {
  const p = linePreset(o, li);
  const ov = o.colorOver || {};
  const top = hx(ov.top || p.top);
  const bottom = hx(ov.bottom || p.bottom);
  const rim = hx(ov.rim || p.rim);
  const outer = hx(ov.outer || p.outer);
  const effect = hx(ov.effect || p.effect);
  const hl = hx(ov.hl || p.hl || hex(light(top, 0.78)));
  const deep = hx(ov.deep || p.deep || hex(dark(bottom, 0.70)));

  let stops;
  if (p.rainbow && !ov.top && !ov.bottom) {
    stops = RAINBOW7.map((c, i) => [i / (RAINBOW7.length - 1), c]);
    stops = [[0, "#fffbdc"]].concat(stops.map(s => [0.015 + s[0] * 0.97, s[1]]));
  } else {
    /* 金属塊の帯構造：白銀ハイライト→純色→反射帯（明暗の段差）→赤銅→暗褐色 */
    stops = [
      [0.000, rgb(mix(hl, [255, 255, 255], 0.55))],
      [0.014, rgb(light(top, 0.34))],
      [0.048, rgb(top)],
      [0.380, rgb(mix(top, bottom, 0.14))],
      [0.560, rgb(mix(top, bottom, 0.52))],
      [0.675, rgb(bottom)],
      [0.755, rgb(mix(bottom, deep, 0.32))],
      [0.830, rgb(mix(bottom, deep, 0.64))],
      [0.905, rgb(deep)],
      [0.962, rgb(dark(deep, 0.30))],
      [1.000, rgb(dark(deep, 0.55))]
    ];
  }
  return {
    top, bottom, rim, outer, effect, stops, hl, deep,
    mid: mix(rim, outer, 0.66),
    ext: mix(dark(outer, 0.10), deep, 0.28),
    rainbow: !!p.rainbow
  };
}

/* =========================================================
   layout
========================================================= */
const mcv = cv2d(8, 8);
const mctx = mcv.getContext("2d");

function setFont(ctx, size, F, spacing, family) {
  ctx.font = F.weight + " " + size + "px " + (family || F.family);
  /* 字間は詰める（日本語の見た目）。ただしシェーピング描画では字間0でも
     アラビア語の合字が切れることがあるので "normal" を使う */
  try { ctx.letterSpacing = spacing === undefined ? "0px" : spacing; } catch (e) {}
}
function measure(ctx, base, F, t) {
  setFont(ctx, base, F);
  const m = ctx.measureText(t);
  return {
    w: m.width / base,
    asc: (m.actualBoundingBoxAscent || base * 0.88) / base,
    desc: (m.actualBoundingBoxDescent || base * 0.12) / base
  };
}

/* ---- 1文字ずつのジャンプ率（文字サイズ強弱） ---- */
const RE_SMALL  = /[ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶｧｨｩｪｫｯｬｭｮㇰ-ㇿ]/;
const RE_HIRA   = /[\u3041-\u309f]/;
const RE_KATA   = /[\u30a1-\u30ff\u31f0-\u31ff]/;
const RE_KANJI  = /[\u3005\u3006\u3400-\u9fff\uf900-\ufaff々〆]/;
const RE_PUNC   = /[!！?？。、，．,.…‥・:：;；]/;
const RE_BRACKET= /[「」『』（）()【】〔〕［］\[\]{}｛｝<>＜＞]/;
const RE_LATIN  = /[A-Za-z0-9]/;
const RE_LONG   = /[ー〜～\-−―—－]/;

function charFactor(ch, j, first) {
  let f = 1;
  if (RE_SMALL.test(ch)) f = 1 - 0.34 * j;
  else if (RE_HIRA.test(ch)) f = 1 - 0.10 * j;
  else if (RE_PUNC.test(ch)) f = 1 - 0.16 * j;
  else if (RE_BRACKET.test(ch)) f = 1 - 0.05 * j;
  else if (RE_LONG.test(ch)) f = 1 - 0.08 * j;
  else if (RE_KANJI.test(ch)) f = 1 + 0.055 * j;
  else if (RE_KATA.test(ch)) f = 1 + 0.03 * j;
  else if (RE_LATIN.test(ch)) f = 1 + 0.10 * j;
  if (first) f *= 1 + 0.05 * j;
  return f;
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const BASE_PX = 200;

/* =========================================================
   文字種の判定（1文字ずつに割ると壊れる言語か）
   - アラビア語・ヘブライ語・タイ語・インド系・結合記号・ZWJ を含む行は
     字形が前後の文字で変わる／右から左に並ぶので、行単位の一括描画に切り替える
   - 日本語・英語・数字だけの行は今まで通り「1文字＝1金属塊」で描く
========================================================= */
const RE_ARABIC   = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const RE_HEBREW   = /[\u0590-\u05FF\uFB1D-\uFB4F]/;
const RE_THAI     = /[\u0E00-\u0E7F]/;
const RE_COMPLEX  = /[\u0900-\u0DFF\u0F00-\u0FFF\u1000-\u109F\u1780-\u17FF]/;
const RE_COMBINING= /[\u0300-\u036F\u0483-\u0489\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u093C\u093E-\u094F\u0951-\u0957\u0F71-\u0F84]/;
const RE_JOINER   = /[\u200C\u200D\uFE0E\uFE0F]/;
const RE_RTL_CHAR = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const RE_LTR_CHAR = /[A-Za-z\u00C0-\u02AF\u0370-\u058F\u0900-\u1FFF\u2C00-\uD7FF\uF900-\uFAFF]/;

function needsShaping(t) {
  return RE_ARABIC.test(t) || RE_HEBREW.test(t) || RE_THAI.test(t) ||
         RE_COMPLEX.test(t) || RE_COMBINING.test(t) || RE_JOINER.test(t);
}
/* 行の地の文の向き（最初の強い文字で決める＝Unicodeの段落方向と同じ考え方） */
function lineDir(t) {
  const chars = Array.from(t);
  for (let i = 0; i < chars.length; i++) {
    if (RE_RTL_CHAR.test(chars[i])) return "rtl";
    if (RE_LTR_CHAR.test(chars[i])) return "ltr";
  }
  return "ltr";
}

/* 行全体を1回のfillText/strokeTextで描くための下準備（幅とインクの天地を実測） */
function planShapedLine(text, F, o, li) {
  const dir = lineDir(text);
  const fam = familyForLine(text, F);
  mctx.save();
  setFont(mctx, BASE_PX, F, "normal", fam);
  try { mctx.direction = dir; } catch (e) {}
  let m = null;
  try { m = mctx.measureText(text); } catch (e) { m = null; }
  const w = Math.max(1, (m && m.width) || BASE_PX * 0.6 * Array.from(text).length);
  const asc = clamp((m && m.actualBoundingBoxAscent) || BASE_PX * 0.80, BASE_PX * 0.35, BASE_PX * 1.5);
  const desc = clamp((m && m.actualBoundingBoxDescent) || BASE_PX * 0.16, 0, BASE_PX * 0.6);
  mctx.restore();
  return { shape: true, t: text, dir, glyphs: [], w, base: BASE_PX, asc, desc, family: fam };
}

function planLine(text, F, o, li) {
  if (needsShaping(text)) return planShapedLine(text, F, o, li);
  const fam = familyForLine(text, F);
  const j = clamp((o.jump === undefined ? 65 : o.jump) / 100, 0, 1.2);
  const seed = (((o.seed | 0) * 2654435761) ^ (li * 7919 + 13) ^ hashStr(text)) >>> 0;
  const rnd = mulberry32(seed);
  const track = 1 - (0.045 + 0.05 * j);
  const chars = Array.from(text);
  const glyphs = [];
  let x = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const f = charFactor(ch, j, i === 0);
    const size = BASE_PX * f;
    setFont(mctx, size, F, undefined, fam);
    const m = mctx.measureText(ch);
    let adv = m.width * track;
    if (RE_PUNC.test(ch)) adv *= 0.84;
    const rot = (rnd() - 0.5) * 0.062 * j;
    const dy = (rnd() - 0.5) * 0.05 * j * size;
    const asc = m.actualBoundingBoxAscent || size * 0.8;
    const dsc = m.actualBoundingBoxDescent || 0;
    glyphs.push({ ch, f, adv, rot, dy, x, cx: 0, asc, dsc });
    x += adv;
  }
  return { glyphs, w: Math.max(1, x), base: BASE_PX, family: fam };
}

function buildLayout(phrase, W, H, o) {
  const F = FONTS[o.font] || FONTS[DEFAULT_FONT];
  const raw = String(phrase).split("\n").map(s => s.trim()).filter(s => s.length > 0);
  if (!raw.length) return null;

  const items = raw.map((t, li) => {
    const p = planLine(t, F, o, li);
    return { t, p, w: Math.max(0.02, p.w / p.base) };
  });
  const sample = measure(mctx, BASE_PX, F, "あ漢A!?g");
  const ascR = clamp(sample.asc, 0.72, 1.18);
  const descR = clamp(sample.desc, 0.04, 0.30);
  const lead = 0.96;

  let pad = 16, sizes = [], guard = 0, g;
  const calc = () => {
    let y = 0; const ys = [];
    for (let i = 0; i < items.length; i++) {
      if (i > 0) y += lead * (sizes[i - 1] + sizes[i]) / 2;
      ys.push(y);
    }
    let top = 1e9, bot = -1e9;
    items.forEach((it, i) => {
      const k = sizes[i] / it.p.base;
      if (it.p.shape) {
        /* シェーピング行は行全体の実測インクで天地を取る */
        top = Math.min(top, ys[i] - it.p.asc * k);
        bot = Math.max(bot, ys[i] + it.p.desc * k);
        return;
      }
      for (const gl of it.p.glyphs) {
        const dy = gl.dy * k;
        top = Math.min(top, ys[i] + dy - ascR * sizes[i] * gl.f);
        bot = Math.max(bot, ys[i] + dy + descR * sizes[i] * gl.f);
      }
    });
    return { ys, top, bot, h: bot - top };
  };

  do {
    const availW = W - pad * 2, availH = H - pad * 2;
    sizes = items.map(it => availW / it.w);
    if (items.length > 1) {
      const r = mulberry32((o.seed | 0) + 77);
      sizes = sizes.map((s, i) => i === 0 ? s : s * (1 - r() * 0.05));
    }
    g = calc();
    if (g.h > availH) { const k = availH / g.h; sizes = sizes.map(s => s * k); g = calc(); }
    const maxS = Math.max.apply(null, sizes);
    pad = 8 + maxS * 0.108 * o.border + maxS * 0.060;
    guard++;
  } while (guard < 3);

  const maxS = Math.max.apply(null, sizes);
  const halfX = Math.max.apply(null, items.map((it, i) => it.w * sizes[i])) / 2;
  const lines = items.map((it, i) => {
    const k = sizes[i] / it.p.base;
    const lineW = it.p.w * k;
    if (it.p.shape) {
      const asc = it.p.asc * k, dsc = it.p.desc * k;
      return {
        t: it.t, size: sizes[i], baseline: g.ys[i] - (g.top + g.bot) / 2, w: lineW,
        shape: true, dir: it.p.dir, asc, dsc, inkA: -asc, inkB: dsc, family: it.p.family,
        ow: 0.74   /* シェーピング書体は字画がもともと太いので、黒フチを少し細くして穴を潰さない */
      };
    }
    const glyphs = it.p.glyphs.map(gl => ({
      ch: gl.ch, f: gl.f, size: sizes[i] * gl.f,
      cx: gl.x * k + gl.adv * k / 2 - lineW / 2,
      dy: gl.dy * k, rot: gl.rot,
      asc: gl.asc * k, dsc: gl.dsc * k
    }));
    /* インクの天地（ベースライン基準・実測）: 金属グラデをここに合わせる */
    let inkA = 1e9, inkB = -1e9;
    glyphs.forEach(gl => {
      if (!gl.ch || !gl.ch.trim()) return;
      inkA = Math.min(inkA, gl.dy - gl.asc);
      inkB = Math.max(inkB, gl.dy + gl.dsc);
    });
    if (!(inkB > inkA)) { inkA = -sizes[i] * 0.8; inkB = sizes[i] * 0.1; }
    return {
      t: it.t, size: sizes[i], baseline: g.ys[i] - (g.top + g.bot) / 2, w: lineW, glyphs,
      inkA, inkB, family: it.p.family
    };
  });

  const slant = o.slant / 55;
  const rot = -4.5 * DEG * slant;
  const skew = -0.20 * slant;

  const grow = maxS * (0.108 * o.border + 0.065);
  const bx = halfX + grow, by = (g.h / 2) + grow;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  [[-bx, -by], [bx, -by], [bx, by], [-bx, by]].forEach(p => {
    const sx = p[0] + skew * p[1], sy = p[1];
    const x = sx * Math.cos(rot) - sy * Math.sin(rot);
    const y = sx * Math.sin(rot) + sy * Math.cos(rot);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  });
  const bw = maxX - minX, bh = maxY - minY;
  const SAFE = 1.05; // アニメのオーバーシュートで見切れないように余白を確保
  const k = Math.min((W - 12) / (bw * SAFE), (H - 12) / (bh * SAFE), 1.6);

  return {
    lines, size: maxS, font: F, rot, skew, k,
    halfW: bw * k / 2, halfH: bh * k / 2,
    ascR, descR
  };
}

/* 1文字ぶんの金属グラデーション（インクの天地にぴったり合わせる） */
function glyphMetal(ctx, g, stops, ang) {
  const asc = g.asc || g.size * 0.82;
  const dsc = g.dsc || g.size * 0.06;
  const h = Math.max(g.size * 0.35, asc + dsc);
  const cy = (dsc - asc) / 2;
  const c = Math.cos(ang), s2 = Math.sin(ang);
  const len = h / Math.max(0.4, Math.abs(s2));
  const gr = ctx.createLinearGradient(-c * len / 2, cy - s2 * len / 2, c * len / 2, cy + s2 * len / 2);
  stops.forEach(st => gr.addColorStop(st[0], st[1]));
  return gr;
}

/* 行全体の金属グラデーション（シェーピング行用。行のインクの天地に合わせる） */
function lineMetal(ctx, ln, stops, ang) {
  const asc = ln.asc || ln.size * 0.8;
  const dsc = ln.dsc || 0;
  const h = Math.max(ln.size * 0.35, asc + dsc);
  const cy = (ln.baseline || 0) + (dsc - asc) / 2;
  const c = Math.cos(ang), s2 = Math.sin(ang);
  const len = h / Math.max(0.4, Math.abs(s2));
  const gr = ctx.createLinearGradient(-c * len / 2, cy - s2 * len / 2, c * len / 2, cy + s2 * len / 2);
  stops.forEach(st => gr.addColorStop(st[0], st[1]));
  return gr;
}

function paintText(ctx, L, o) {
  ctx.save();
  ctx.rotate(L.rot);
  ctx.transform(1, 0, L.skew, 1, 0, 0);
  ctx.scale(L.k, L.k);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = o.join || "round";
  ctx.miterLimit = 2.2;
  if (o.dx || o.dy) ctx.translate(o.dx || 0, o.dy || 0);
  for (const ln of L.lines) {
    if (ln.shape) { paintRun(ctx, L, ln, o); continue; }
    const base = ln.size || L.size || 1;
    for (const g of ln.glyphs) {
      if (!g.ch || !g.ch.trim()) continue;
      const rel = g.size / base;
      ctx.save();
      ctx.translate(g.cx, ln.baseline + (g.dy || 0));
      if (g.rot) ctx.rotate(g.rot);
      setFont(ctx, g.size, L.font, undefined, ln.family);
      /* 文字ごとに金属グラデを張る（パチンコの7図柄と同じ「1文字=1金属塊」） */
      let fill = o.fill;
      if (o.stops) fill = glyphMetal(ctx, g, o.stops, o.gradAngle);
      if (o.lw && (o.stroke || fill)) { ctx.lineWidth = o.lw * rel; ctx.strokeStyle = o.stroke || fill; ctx.strokeText(g.ch, 0, 0); }
      if (fill) { ctx.fillStyle = fill; ctx.fillText(g.ch, 0, 0); }
      if (o.bolden) {
        ctx.lineWidth = (L.font.bolden + (o.extraBold || 0)) * g.size;
        ctx.strokeStyle = fill || o.stroke;
        ctx.strokeText(g.ch, 0, 0);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

/* シェーピング行を丸ごと描く。1文字に割らないのでアラビア語の連結・RTL・合字がそのまま生きる */
function paintRun(ctx, L, ln, o) {
  ctx.save();
  ctx.direction = ln.dir || "ltr";
  setFont(ctx, ln.size, L.font, "normal", ln.family);
  let fill = o.fill;
  if (o.stops) fill = lineMetal(ctx, ln, o.stops, o.gradAngle);
  const y = ln.baseline || 0;
  if (o.lw && (o.stroke || fill)) {
    ctx.lineWidth = o.lw; ctx.strokeStyle = o.stroke || fill;
    ctx.strokeText(ln.t, 0, y);
  }
  if (fill) { ctx.fillStyle = fill; ctx.fillText(ln.t, 0, y); }
  if (o.bolden) {
    ctx.lineWidth = ((L.font.bolden || 0) + (o.extraBold || 0)) * ln.size;
    ctx.strokeStyle = fill || o.stroke;
    ctx.strokeText(ln.t, 0, y);
  }
  ctx.restore();
}

/* =========================================================
   text block layers (drawn centered at 0,0)
========================================================= */
function paintBlock(ctx, L, o, pals) {
  for (let li = 0; li < L.lines.length; li++) {
    const ln = L.lines[li];
    const pal = Array.isArray(pals) ? (pals[li] || pals[0]) : pals;
    const LL = Object.assign({}, L, {
      lines: [ln], size: ln.size,
      halfW: Math.max(ln.w / 2, ln.size * 0.5), halfH: ln.size * 0.55
    });
    paintLineBlock(ctx, LL, o, pal);
  }
}

function paintLineBlock(ctx, L, o, pal) {
  const size = L.size;
  const owLine = ((L.lines && L.lines[0] && L.lines[0].ow) || 1);
  /* パチンコの分厚い金属文字：黒フチも内リムも太く、下に重い影を落とす */
  const Wo = size * 0.098 * o.border * ((L.font && L.font.ow) || 1) * owLine;
  const Wm = size * 0.030 * o.border;
  const Wr = size * 0.017 * o.border;
  /* 塗りは bolden 分だけ太らせているので、縁取りも同じ分だけ外へ広げる
     （そうしないと内フチが文字のど真ん中に出てしまう） */
  const bolW = (L.font.bolden || 0) * size;
  const dep = o.depth / 55;
  const ext = size * 0.098 * dep;

  // 1. outer glow（発光色を濃く）
  ctx.save();
  ctx.filter = "blur(" + (size * 0.085) + "px)";
  const gc = rgba(pal.effect, 0.42);
  paintText(ctx, L, { lw: 2.2 * Wo, stroke: gc, fill: gc });
  ctx.restore();

  // 2. drop shadow（広く濃い影＋締まった影の二重）
  ctx.save();
  ctx.filter = "blur(" + (size * 0.055) + "px)";
  const sc0 = "rgba(20,2,0,0.42)";
  paintText(ctx, L, { lw: bolW + 2.1 * Wo, stroke: sc0, fill: sc0, dx: size * 0.062 * dep, dy: size * 0.085 * dep, join: "round" });
  ctx.restore();
  ctx.save();
  ctx.filter = "blur(" + (size * 0.018) + "px)";
  const sc = "rgba(14,1,0,0.62)";
  paintText(ctx, L, { lw: bolW + 2 * Wo, stroke: sc, fill: sc, dx: size * 0.04 * dep, dy: size * 0.052 * dep, join: "round" });
  ctx.restore();

  // 3. extrusion (立体的な厚み・暗い銅色→黒)
  if (ext > 0.5) {
    const eg = ctx.createLinearGradient(0, -size, 0, size);
    eg.addColorStop(0, rgb(light(pal.ext, 0.10)));
    eg.addColorStop(0.35, rgb(pal.ext));
    eg.addColorStop(0.72, rgb(dark(pal.ext, 0.45)));
    eg.addColorStop(1, "#0b0200");
    const steps = Math.max(6, Math.round(ext / 0.95));
    for (let i = steps; i >= 1; i--) {
      const p = i / steps;
      paintText(ctx, L, { lw: bolW + 2 * Wo, fill: eg, dx: ext * p * 0.58, dy: ext * p * 0.86, join: "miter" });
    }
  }

  // 4. outer border（黒フチ）
  const og = ctx.createLinearGradient(0, -size * 0.8, 0, size * 0.8);
  og.addColorStop(0, rgb(light(pal.outer, 0.26)));
  og.addColorStop(0.40, rgb(pal.outer));
  og.addColorStop(1, rgb(dark(pal.outer, 0.5)));
  paintText(ctx, L, { lw: bolW + 2 * Wo, stroke: og, fill: og, join: "miter" });

  // 5. mid border（暗い金属の段差）
  const mg = ctx.createLinearGradient(0, -size * 0.7, 0, size * 0.7);
  mg.addColorStop(0, rgb(light(pal.mid, 0.42)));
  mg.addColorStop(0.45, rgb(pal.mid));
  mg.addColorStop(1, rgb(dark(pal.mid, 0.48)));
  paintText(ctx, L, { lw: bolW + 2 * Wm, stroke: mg, fill: mg, join: "miter" });

  // 6. inner rim（金色の内リム・上は白銀に光る）
  const rg = ctx.createLinearGradient(0, -size * 0.75, 0, size * 0.75);
  rg.addColorStop(0, rgb(mix(pal.rim, [255, 255, 255], 0.62)));
  rg.addColorStop(0.22, rgb(light(pal.rim, 0.20)));
  rg.addColorStop(0.55, rgb(pal.rim));
  rg.addColorStop(0.88, rgb(mix(pal.rim, pal.deep, 0.55)));
  rg.addColorStop(1, rgb(dark(pal.rim, 0.45)));
  paintText(ctx, L, { lw: bolW + 2 * Wr, stroke: rg, fill: rg, join: "miter" });

  // 7. body gradient
  const fc = cv2d(ctx.canvas.width, ctx.canvas.height);
  const f = fc.getContext("2d");
  f.setTransform(ctx.getTransform());
  f.lineJoin = "round";
  const ang = o.angle * DEG;
  const span = Math.max(L.halfW, L.halfH) * 2.35;
  /* グラデは「この行のインクの天地」にぴったり合わせる。
     ブロック中心や halfW 基準だと帯構造がずれて白飛び／中間色潰れを起こすため */
  const ln0 = (L.lines && L.lines[0]) || { baseline: 0 };
  /* レイアウト座標は paintText 内で k 倍されるので、スプライト空間の座標に直す。
     天地はフォントの ascent ではなく実測インク箱（inkA/inkB）を使う */
  const SX = size * (L.k || 1);
  const KK = L.k || 1;
  const yA = ln0.inkA !== undefined ? (ln0.baseline + ln0.inkA) : (ln0.baseline * KK - (L.ascR || 0.88) * SX);
  const yB = ln0.inkB !== undefined ? (ln0.baseline + ln0.inkB) : (ln0.baseline * KK + (L.descR || 0.12) * SX);
  const gy = (yA + yB) / 2, gh = Math.max(SX * 0.2, yB - yA);
  /* 本体は1文字ずつ金属グラデを張る（行全体のグラデだと上段の画だけ白っぽくなる） */
  paintText(f, L, { stops: pal.stops, gradAngle: ang, bolden: true });

  // 8. metallic gloss（上下の明暗＋金属の段差）
  f.globalCompositeOperation = "source-atop";
  const gl = f.createLinearGradient(0, yA, 0, yB);
  gl.addColorStop(0, "rgba(255,255,255,0.07)");
  gl.addColorStop(0.10, "rgba(255,255,255,0.015)");
  gl.addColorStop(0.22, "rgba(0,0,0,0.10)");
  gl.addColorStop(0.42, "rgba(0,0,0,0)");
  gl.addColorStop(0.60, "rgba(0,0,0,0.06)");
  gl.addColorStop(0.76, "rgba(0,0,0,0.16)");
  gl.addColorStop(0.90, "rgba(0,0,0,0.30)");
  gl.addColorStop(1, "rgba(0,0,0,0.16)");
  f.fillStyle = gl; f.fillRect(-span, -span, span * 2, span * 2);

  // 8b. キャンディ調の水平ハイライト（パチンコ文字の要）
  const hy = yA + gh * 0.175;
  const hh = gh * 0.085;
  const hb = f.createLinearGradient(0, hy - hh, 0, hy + hh);
  hb.addColorStop(0, "rgba(255,255,255,0)");
  hb.addColorStop(0.30, "rgba(255,255,232,0.08)");
  hb.addColorStop(0.47, "rgba(255,255,236,0.11)");
  hb.addColorStop(0.60, "rgba(255,255,236,0.09)");
  hb.addColorStop(0.80, "rgba(255,255,255,0.05)");
  hb.addColorStop(1, "rgba(255,255,255,0)");
  f.fillStyle = hb; f.fillRect(-span, -span, span * 2, span * 2);

  // 8c. 下側の照り返し（細い反射帯）
  const ry = yA + gh * 0.80;
  const rb = f.createLinearGradient(0, ry - gh * 0.10, 0, ry + gh * 0.10);
  rb.addColorStop(0, "rgba(255,255,255,0)");
  rb.addColorStop(0.55, rgb(mix(pal.bottom, [255, 255, 255], 0.28)).replace("rgb(", "rgba(").replace(")", ",0.20)"));
  rb.addColorStop(1, "rgba(255,255,255,0)");
  f.fillStyle = rb; f.fillRect(-span, -span, span * 2, span * 2);

  // 9. specular band（斜めのキラッ・細い反射光2本）
  f.save();
  f.rotate((o.angle - 40) * DEG);
  const band = f.createLinearGradient(0, -SX * 0.85, 0, SX * 0.85);
  band.addColorStop(0.000, "rgba(255,255,255,0)");
  band.addColorStop(0.300, "rgba(255,255,255,0)");
  band.addColorStop(0.352, "rgba(255,255,255,0.30)");
  band.addColorStop(0.385, "rgba(255,255,255,0.60)");
  band.addColorStop(0.415, "rgba(255,255,255,0)");
  band.addColorStop(0.620, "rgba(255,255,255,0)");
  band.addColorStop(0.660, "rgba(255,255,255,0.42)");
  band.addColorStop(0.688, "rgba(255,255,255,0)");
  band.addColorStop(1.000, "rgba(255,255,255,0)");
  f.fillStyle = band; f.fillRect(-span, -span, span * 2, span * 2);
  f.restore();
  f.globalCompositeOperation = "source-over";
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fc, 0, 0);
  ctx.restore();

  // 10. 内側のツヤ（塗りの上から細く強く）
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  paintText(ctx, L, { lw: bolW + Math.max(1.4, size * 0.009), stroke: "rgba(255,250,214,0.75)" });
  ctx.restore();

  // 10b. 内側の落ち影（下辺を重くして厚みを出す）
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  paintText(ctx, L, { lw: bolW + size * 0.022, stroke: "rgba(26,0,0,0.50)", dx: 0, dy: size * 0.026, join: "round" });
  ctx.restore();

  // 11. top sheen
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  const tg = ctx.createLinearGradient(0, yA, 0, yA + gh * 0.55);
  tg.addColorStop(0, "rgba(255,255,255,0.12)");
  tg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = tg; ctx.fillRect(-4000, -4000, 8000, 8000);
  ctx.restore();
}

/* =========================================================
   sprite
========================================================= */
function buildSprite(phrase, o) {
  const sz = SIZES[o.size] || SIZES.stamp;
  const L = buildLayout(phrase, sz.w, sz.h, o);
  if (!L) return null;
  const pals = L.lines.map((ln, li) => makePalette(o, li));
  const pal = pals[0];
  const pad = L.size * 0.34 + 12;
  const w = (L.halfW + pad) * 2;
  const h = (L.halfH + pad) * 2;
  const PIX = clamp(Math.round(2900 / Math.max(w, h)), 1, 3);

  const cv = cv2d(w * PIX, h * PIX);
  const c = cv.getContext("2d");
  c.scale(PIX, PIX);
  c.translate(w / 2, h / 2);
  paintBlock(c, L, o, pals);

  // side face (3D extrusion body)
  const side = cv2d(w * PIX, h * PIX);
  const s = side.getContext("2d");
  s.scale(PIX, PIX);
  s.translate(w / 2, h / 2);
  const sg = s.createLinearGradient(0, -h / 2, 0, h / 2);
  sg.addColorStop(0, rgb(light(pal.ext, 0.15)));
  sg.addColorStop(0.5, rgb(pal.ext));
  sg.addColorStop(1, rgb(dark(pal.ext, 0.45)));
  const Wo = L.size * 0.078 * o.border * ((L.font && L.font.ow) || 1) * ((L.lines && L.lines[0] && L.lines[0].ow) || 1);
  const bolW = (L.font.bolden || 0) * L.size;
  s.lineJoin = "round";
  paintText(s, L, { lw: bolW + 2 * Wo, stroke: sg, fill: sg });

  return {
    cv, side, w, h, PIX, L, pal, pals,
    depth: L.size * 0.30 * (o.depth / 55) * (o.depth > 0 ? 1 : 0)
  };
}

/* =========================================================
   effects (all animated by T / frame)
========================================================= */
function fxHalo(ctx, W, H, r, a, T) {
  const cx = W / 2, cy = H * 0.51, R = Math.hypot(W, H);
  const pulse = 0.82 + 0.18 * Math.sin(T * 6.5);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.55);
  g.addColorStop(0, "rgba(255,236,120," + (0.30 * a * pulse) + ")");
  g.addColorStop(0.30, "rgba(255,196,0," + (0.17 * a * pulse) + ")");
  g.addColorStop(0.62, "rgba(255,120,0," + (0.07 * a) + ")");
  g.addColorStop(1, "rgba(255,90,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const n = Math.round(22 + 18 * a);
  const rot = T * 0.40;
  for (let i = 0; i < n; i++) {
    const ang = rot + (i / n) * Math.PI * 2;
    const half = (Math.PI / n) * (0.25 + 0.32 * r());
    const r0 = Math.min(W, H) * 0.08;
    const r1 = R * (0.55 + 0.3 * r());
    const rg = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    const warm = (i % 3) === 1;
    rg.addColorStop(0, warm ? "rgba(255,120,40," + (0.42 * a * pulse) + ")" : "rgba(255,250,190," + (0.56 * a * pulse) + ")");
    rg.addColorStop(0.42, warm ? "rgba(255,60,0," + (0.18 * a) + ")" : "rgba(255,204,0," + (0.22 * a) + ")");
    rg.addColorStop(1, "rgba(255,160,0,0)");
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r1, ang - half, ang + half); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function fxFocus(ctx, W, H, r, a, T, pose) {
  const cx = W / 2 + (pose ? pose.tx : 0), cy = H / 2 + (pose ? pose.ty : 0);
  const R = Math.hypot(W, H);
  const breathe = 1 + 0.05 * Math.sin(T * 12);
  const inner = Math.min(W, H) * (0.34 - 0.05 * a) * breathe;
  const n = Math.round(48 + 118 * a);
  const tris = [];
  for (let i = 0; i < n; i++) {
    const ang = r() * Math.PI * 2 + T * 0.25;
    const spread = (0.0016 + 0.010 * r()) * (0.7 + a);
    const r0 = inner * (0.9 + r() * 0.5);
    const r1 = R * (1.0 + r() * 0.45);
    const q = r();
    tris.push({
      p1: [cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0],
      p2: [cx + Math.cos(ang - spread) * r1, cy + Math.sin(ang - spread) * r1],
      p3: [cx + Math.cos(ang + spread) * r1, cy + Math.sin(ang + spread) * r1],
      al: (0.55 + 0.42 * r()) * clamp(a * 1.25, 0, 1),
      kind: q < 0.10 ? 2 : (q < 0.34 ? 1 : 0)
    });
  }
  for (const t of tris) {
    ctx.beginPath(); ctx.moveTo(t.p1[0], t.p1[1]); ctx.lineTo(t.p2[0], t.p2[1]); ctx.lineTo(t.p3[0], t.p3[1]); ctx.closePath();
    ctx.fillStyle = t.kind === 2 ? "rgba(255,26,0," + t.al + ")" : (t.kind === 1 ? "rgba(255,204,0," + t.al + ")" : "rgba(255,255,255," + t.al + ")");
    ctx.fill();
    ctx.strokeStyle = t.kind === 0 ? "rgba(255,120,0," + (0.30 * t.al) + ")" : "rgba(110,6,0," + (0.34 * t.al) + ")";
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

function boltPath(x0, y0, x1, y1, depth, r, jag) {
  let pts = [[x0, y0], [x1, y1]];
  let disp = Math.hypot(x1 - x0, y1 - y0) * jag;
  for (let d = 0; d < depth; d++) {
    const np = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      np.push(A);
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 1;
      const off = (r() - 0.5) * disp;
      np.push([mx + (-dy / len) * off, my + (dx / len) * off]);
    }
    np.push(pts[pts.length - 1]);
    pts = np; disp *= 0.56;
  }
  return pts;
}
function strokeBolt(ctx, pts, w, col, core) {
  core = core || "#ffffff";
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "lighter";
  ctx.shadowColor = col; ctx.shadowBlur = Math.max(10, w * 4.2);
  ctx.strokeStyle = col; ctx.lineWidth = w * 2.4; ctx.globalAlpha = 0.90;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = col; ctx.lineWidth = w * 1.05; ctx.globalAlpha = 1;
  ctx.stroke();
  ctx.strokeStyle = core; ctx.lineWidth = Math.max(0.9, w * 0.36);
  ctx.stroke();
  ctx.restore();
}
function fxThunder(ctx, W, H, r, a, T, layer, pose) {
  const flick = (Math.sin(T * 30) > -0.3) ? 1 : 0.55;
  const n = Math.round(1 + 3 * a);
  const cx = W / 2 + (pose ? pose.tx : 0), cy = H / 2 + (pose ? pose.ty : 0);
  const col = layer === "front" ? "rgba(0,190,255,1)" : "rgba(255,20,190,1)";
  const core = layer === "front" ? "#ffffff" : "rgba(190,245,255,1)";
  for (let i = 0; i < n; i++) {
    const edge = Math.floor(r() * 4);
    let sx, sy;
    if (edge === 0) { sx = r() * W; sy = -H * 0.08; }
    else if (edge === 1) { sx = W * 1.05; sy = r() * H; }
    else if (edge === 2) { sx = r() * W; sy = H * 1.08; }
    else { sx = -W * 0.05; sy = r() * H; }
    const tx = cx + (r() - 0.5) * W * 0.6;
    const ty = cy + (r() - 0.5) * H * 0.6;
    const w = (2.1 + r() * 2.6) * (0.72 + a * 0.78) * (W / 320) * flick;
    const pts = boltPath(sx, sy, tx, ty, 5, r, 0.34);
    strokeBolt(ctx, pts, w, col, core);
    const bn = Math.floor(r() * 3);
    for (let b = 0; b < bn; b++) {
      const idx = Math.floor(r() * (pts.length - 3)) + 1;
      const p = pts[idx], q = pts[Math.min(pts.length - 1, idx + 2)];
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + (r() - 0.5) * 1.7;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) * (1.2 + r() * 1.8);
      strokeBolt(ctx, boltPath(p[0], p[1], p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len, 3, r, 0.4), w * 0.55, col, core);
    }
  }
}

function star4(ctx, x, y, rr) {
  ctx.beginPath();
  ctx.moveTo(0, -rr);
  ctx.quadraticCurveTo(rr * 0.09, -rr * 0.09, rr, 0);
  ctx.quadraticCurveTo(rr * 0.09, rr * 0.09, 0, rr);
  ctx.quadraticCurveTo(-rr * 0.09, rr * 0.09, -rr, 0);
  ctx.quadraticCurveTo(-rr * 0.09, -rr * 0.09, 0, -rr);
  ctx.fill();
}
function fxSparkle(ctx, W, H, r, a, T) {
  const n = Math.round(7 + 16 * a);
  const cx = W / 2, cy = H / 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const ang = r() * Math.PI * 2;
    const rad = Math.min(W, H) * (0.14 + Math.pow(r(), 0.7) * 0.55);
    const x = cx + Math.cos(ang) * rad * 1.1;
    const y = cy + Math.sin(ang) * rad * 0.88;
    const tw = 0.55 + 0.45 * Math.sin(T * 9 + i * 2.1);
    const rr = Math.min(W, H) * (0.009 + Math.pow(r(), 2) * 0.032) * (0.65 + a * 0.75) * tw;
    ctx.save(); ctx.translate(x, y);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rr * 3.6);
    g.addColorStop(0, "rgba(255,252,220,1)");
    g.addColorStop(0.30, "rgba(255,206,0,0.72)");
    g.addColorStop(0.65, "rgba(255,120,0,0.22)");
    g.addColorStop(1, "rgba(255,90,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rr * 3.6, 0, Math.PI * 2); ctx.fill();
    // カラーの十字フレア（マゼンタ／シアン／金）を混ぜてギラつかせる
    if (i % 3 === 0 && rr > Math.min(W, H) * 0.016) {
      const cc = ["255,0,140", "0,220,255", "255,220,0"][i % 6 === 0 ? 0 : (i % 2 ? 1 : 2)];
      const lw = Math.min(W, H) * 0.34 * (0.6 + 0.6 * tw);
      const cg = ctx.createLinearGradient(-lw, 0, lw, 0);
      cg.addColorStop(0, "rgba(" + cc + ",0)");
      cg.addColorStop(0.5, "rgba(" + cc + ",0.85)");
      cg.addColorStop(1, "rgba(" + cc + ",0)");
      ctx.fillStyle = cg;
      ctx.fillRect(-lw, -Math.max(0.8, rr * 0.11), lw * 2, Math.max(1.6, rr * 0.22));
    }
    ctx.fillStyle = "rgba(255,255,255,1)"; star4(ctx, 0, 0, rr);
    ctx.restore();
  }
  // anamorphic lens flare
  const fl = Math.round(1 + 2 * a);
  for (let i = 0; i < fl; i++) {
    const x = cx + (r() - 0.5) * W * 0.9;
    const y = cy + (r() - 0.5) * H * 0.75;
    const len = Math.min(W, H) * (0.30 + r() * 0.35);
    const g = ctx.createLinearGradient(x - len, y, x + len, y);
    g.addColorStop(0, "rgba(80,180,255,0)");
    g.addColorStop(0.35, "rgba(120,210,255," + (0.30 * a) + ")");
    g.addColorStop(0.5, "rgba(255,255,255," + (0.95 * a) + ")");
    g.addColorStop(0.65, "rgba(120,210,255," + (0.30 * a) + ")");
    g.addColorStop(1, "rgba(80,180,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - len, y - Math.max(1.2, W * 0.006), len * 2, Math.max(2.4, W * 0.012));
  }
  // bokeh
  const bk = Math.round(6 + 12 * a);
  for (let i = 0; i < bk; i++) {
    const x = r() * W;
    const y = ((r() * H) + T * 8 * (0.3 + r())) % H;
    const rr = (2 + r() * 7) * (0.6 + a * 0.7);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, "rgba(255,255,255," + (0.35 * a) + ")");
    g.addColorStop(0.7, "rgba(255,230,150," + (0.16 * a) + ")");
    g.addColorStop(1, "rgba(255,200,80,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function fxFlame(ctx, W, H, r, a, T, pose) {
  const cx = W / 2, baseY = H * 0.96;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const aura = ctx.createRadialGradient(cx, H * 0.55, 0, cx, H * 0.55, Math.max(W, H) * 0.6);
  aura.addColorStop(0, "rgba(255,140,0," + (0.46 * a) + ")");
  aura.addColorStop(0.45, "rgba(255,60,0," + (0.28 * a) + ")");
  aura.addColorStop(0.75, "rgba(220,0,0," + (0.14 * a) + ")");
  aura.addColorStop(1, "rgba(180,0,0,0)");
  ctx.fillStyle = aura; ctx.fillRect(0, 0, W, H);

  const tongues = Math.round(10 + 18 * a);
  for (let i = 0; i < tongues; i++) {
    const ph = r() * 6.28;
    const wob = Math.sin(T * 5 + ph) * W * 0.012;
    const x = cx + (r() - 0.5) * W * 1.1 + wob;
    const h = H * (0.25 + 0.55 * r()) * (0.55 + a * 0.75) * (0.85 + 0.15 * Math.sin(T * 6 + ph));
    const w = W * (0.05 + 0.10 * r());
    const grad = ctx.createLinearGradient(0, baseY, 0, baseY - h);
    grad.addColorStop(0, "rgba(255,10,0,0)");
    grad.addColorStop(0.10, "rgba(255,40,0," + (0.78 * a) + ")");
    grad.addColorStop(0.42, "rgba(255,110,0," + (0.84 * a) + ")");
    grad.addColorStop(0.74, "rgba(255,214,0," + (0.90 * a) + ")");
    grad.addColorStop(1, "rgba(255,255,230," + (0.96 * a) + ")");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, baseY);
    ctx.bezierCurveTo(x - w * .55, baseY - h * .38, x - w * .05, baseY - h * .62, x + Math.sin(T * 7 + ph) * w * .3, baseY - h);
    ctx.bezierCurveTo(x + w * .55, baseY - h * .55, x + w * .35, baseY - h * .26, x + w / 2, baseY);
    ctx.closePath(); ctx.fill();
  }
  const sparks = Math.round(18 + 34 * a);
  for (let i = 0; i < sparks; i++) {
    const ph = r();
    const x = cx + (r() - 0.5) * W * 1.0;
    const prog = (T * (0.45 + ph * 0.5) + ph) % 1;
    const y = baseY - prog * H * 0.95;
    const rr = (1.1 + r() * 2.8) * (1 - prog * 0.6);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr * 3.4);
    g.addColorStop(0, "rgba(255,252,190," + (1 * a * (1 - prog * 0.4)) + ")");
    g.addColorStop(0.4, "rgba(255,180,0," + (0.7 * a * (1 - prog * 0.5)) + ")");
    g.addColorStop(1, "rgba(255,80,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr * 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function fxShock(ctx, W, H, r, a, T, pose) {
  const cx = W / 2 + (pose ? pose.tx : 0), cy = H / 2 + (pose ? pose.ty : 0);
  ctx.save();
  const rings = 3;
  for (let i = 0; i < rings; i++) {
    const p = ((T * 1.25 + i / rings) % 1);
    const rr = Math.min(W, H) * (0.18 + p * 0.62);
    const al = (1 - p) * 0.95 * a;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.18, rr * 0.86, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,235,120," + (al * 0.55) + ")";
    ctx.lineWidth = Math.max(4, (1 - p) * 17);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,60,0," + al + ")";
    ctx.lineWidth = Math.max(2.4, (1 - p) * 10);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255," + al + ")";
    ctx.lineWidth = Math.max(1.4, (1 - p) * 4.2);
    ctx.stroke();
  }
  const shards = Math.round(14 + 28 * a);
  for (let i = 0; i < shards; i++) {
    const ang = r() * Math.PI * 2;
    const p = ((T * 0.9 + r()) % 1);
    const rad = Math.min(W, H) * (0.16 + p * 0.6);
    const x = cx + Math.cos(ang) * rad * 1.15;
    const y = cy + Math.sin(ang) * rad * 0.85;
    const s = (1.5 + r() * 4.5) * (0.5 + a * 0.6) * (1 - p * 0.5);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(r() * 6.28 + T * 2);
    ctx.beginPath(); ctx.moveTo(-s, -s * .5); ctx.lineTo(s * .9, -s * .2); ctx.lineTo(s * .2, s * .8); ctx.closePath();
    ctx.fillStyle = "rgba(255,226,0," + (0.95 * (1 - p)) + ")"; ctx.fill();
    ctx.strokeStyle = "rgba(120,20,0,0.55)"; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* 金貨・紙吹雪（パーティクル） */
function fxCoins(ctx, W, H, r, a, T) {
  if (a <= 0.01) return;
  const n = Math.round(14 + 42 * a);
  const unit = Math.min(W, H);
  const cols = ["#ffd000", "#ff1a1a", "#ffffff", "#ff7a00", "#ffe680", "#ff2fb0"];
  ctx.save();
  for (let i = 0; i < n; i++) {
    const coin = r() < 0.58;
    const ph = r();
    const speed = 0.34 + r() * 0.8;
    const x0 = W * (0.03 + 0.94 * r());
    const sway = (r() - 0.5) * W * 0.2;
    const sz = unit * (0.026 + r() * 0.03) * (coin ? 1 : 1.1);
    const p = (ph + T * speed * 0.42) % 1;
    const y = -H * 0.2 + p * H * 1.4;
    const x = x0 + Math.sin(p * Math.PI * 2.2 + ph * 9) * sway;
    const rot = (p * 3 + ph) * 2.6;
    const fade = Math.min(1, Math.sin(p * Math.PI) * 2.6);
    ctx.globalAlpha = clamp(a * 1.2, 0, 1) * fade;
    if (coin) {
      const spin = Math.abs(Math.cos(rot * 1.7));
      const cw = sz * (0.22 + 0.78 * spin);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.4);
      const g = ctx.createLinearGradient(-cw, -sz, cw, sz);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.34, "#ffd000"); g.addColorStop(0.70, "#cc7a00"); g.addColorStop(1, "#ffe97a");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, cw, sz, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(110,55,0,.9)"; ctx.lineWidth = Math.max(0.7, sz * 0.11); ctx.stroke();
      if (cw > sz * 0.42) {
        ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = Math.max(0.5, sz * 0.07);
        ctx.beginPath(); ctx.ellipse(0, 0, cw * 0.6, sz * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = cols[(i + Math.floor(ph * 10)) % cols.length];
      ctx.fillRect(-sz * 0.6, -sz * 0.26, sz * 1.2, sz * 0.52);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/* 氷の破片（鋭い結晶） */
function fxIce(ctx, W, H, r, a, T) {
  if (a <= 0.01) return;
  const n = Math.round(10 + 22 * a);
  const unit = Math.min(W, H);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const ph = r();
    const speed = 0.25 + r() * 0.55;
    const x0 = W * (0.02 + 0.96 * r());
    const sz = unit * (0.05 + r() * 0.09);
    const p = (ph + T * speed * 0.3) % 1;
    const y = -H * 0.15 + p * H * 1.3;
    const x = x0 + Math.sin(p * Math.PI * 1.8 + ph * 7) * W * 0.05;
    const rot = ph * 6 + T * (0.6 + ph);
    const fade = Math.min(1, Math.sin(p * Math.PI) * 3.0);
    ctx.globalAlpha = clamp(a * 1.1, 0, 1) * fade;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const g = ctx.createLinearGradient(-sz, -sz, sz, sz);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.40, "rgba(90,230,255,.95)");
    g.addColorStop(1, "rgba(0,90,210,.75)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -sz);
    ctx.lineTo(sz * 0.42, -sz * 0.1);
    ctx.lineTo(sz * 0.16, sz);
    ctx.lineTo(-sz * 0.3, sz * 0.25);
    ctx.lineTo(-sz * 0.22, -sz * 0.45);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = Math.max(0.5, sz * 0.06); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/* 縁が虹色に光る */
function rainbowRim(ctx, S, W, H, pose, amt) {
  if (amt <= 0.01) return;
  if (!glossCanvas || glossCanvas.width !== ctx.canvas.width || glossCanvas.height !== ctx.canvas.height) {
    glossCanvas = cv2d(ctx.canvas.width, ctx.canvas.height);
  }
  const g = glossCanvas.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, glossCanvas.width, glossCanvas.height);
  g.setTransform(ctx.getTransform());
  const put = (scale) => {
    g.save();
    g.translate(W / 2 + pose.tx, H / 2 + pose.ty);
    if (pose.rotZ) g.rotate(pose.rotZ);
    g.scale(pose.scale * scale, pose.scale * scale);
    g.drawImage(S.cv, -S.w / 2, -S.h / 2, S.w, S.h);
    g.restore();
  };
  g.save();
  put(1.004);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-in";
  const ang = 40 * DEG;
  const L = Math.hypot(W, H);
  const grad = g.createLinearGradient(W / 2 - Math.cos(ang) * L, H / 2 - Math.sin(ang) * L,
                                      W / 2 + Math.cos(ang) * L, H / 2 + Math.sin(ang) * L);
  RAINBOW7.forEach((c, i) => grad.addColorStop(i / (RAINBOW7.length - 1), c));
  g.fillStyle = grad;
  g.fillRect(0, 0, glossCanvas.width, glossCanvas.height);
  g.globalCompositeOperation = "destination-out";
  g.setTransform(ctx.getTransform());
  put(0.955);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.restore();
  ctx.save();
  ctx.globalAlpha = clamp(amt, 0, 1) * 0.9;
  ctx.drawImage(glossCanvas, 0, 0, W, H);
  ctx.restore();
}

function fxImpact(ctx, W, H, amt, pal) {
  const cx = W / 2, cy = H / 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const R = Math.min(W, H) * (0.35 + (1 - amt) * 0.55);
  const g = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.05);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.45, "rgba(255,246,150," + (0.95 * amt) + ")");
  g.addColorStop(0.62, "rgba(255,170,0," + (0.65 * amt) + ")");
  g.addColorStop(1, "rgba(255,90,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, R * 1.05, 0, Math.PI * 2); ctx.fill();

  // burst rays
  const n = 26;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + 0.1;
    const r0 = R * 0.55, r1 = R * (1.15 + 0.25 * Math.sin(i * 3));
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang - 0.012) * r0, cy + Math.sin(ang - 0.012) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.lineTo(cx + Math.cos(ang + 0.012) * r0, cy + Math.sin(ang + 0.012) * r0);
    ctx.fillStyle = "rgba(255,224,60," + (0.85 * amt) + ")";
    ctx.fill();
  }
  ctx.restore();
}

function drawFlash(ctx, W, H, amt, pal) {
  const cx = W / 2, cy = H / 2;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.62);
  g.addColorStop(0, "rgba(255,255,255," + (0.96 * amt) + ")");
  g.addColorStop(0.32, "rgba(255,250,190," + (0.82 * amt) + ")");
  g.addColorStop(0.62, "rgba(255,196,0," + (0.42 * amt) + ")");
  g.addColorStop(1, "rgba(255,140,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* =========================================================
   easings + motions
========================================================= */
const eoc = t => 1 - Math.pow(1 - t, 3);
const eic = t => t * t * t;
const eoBack = (t, s) => { s = s === undefined ? 1.7 : s; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); };
const eoElastic = t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;

const MOTIONS = {
  /* 大当りストーリー：暗転→タメ→集中線→叩きつけ着弾→爆発→金貨→虹色→暗転（ループ循環） */
  story: {
    pose: (t) => {
      const S = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
      const land = 0.22;
      let dim;
      if (t < 0.10) dim = 1;
      else if (t < 0.20) dim = 1 - 0.86 * S(0.10, 0.20, t);
      else if (t < 0.92) dim = 0.07;
      else dim = 0.07 + 0.93 * S(0.92, 1, t);
      const alpha = t < 0.185 ? 0 : (t < 0.218 ? S(0.185, 0.218, t) : 1);
      let scale = 1;
      if (t >= land && t < 0.34) {
        const k = Math.min(1, (t - land) / 0.12);
        scale = 2.3 - 1.3 * eoBack(k, 3.2);
      } else if (t >= 0.34) {
        scale = 1 + 0.018 * Math.sin((t - 0.34) * 26);
      }
      const sh = t >= land ? Math.max(0, 1 - (t - land) * 9) : 0;
      const rainbowAmt = t < 0.62 ? 0 : (t < 0.68 ? S(0.62, 0.68, t) : (t < 0.86 ? 1 : 1 - S(0.86, 0.93, t)));
      return {
        scale,
        rotY: 0, rotX: 0, rotZ: 0.012 * Math.sin(t * 40) * Math.max(0, 1 - t * 3),
        tx: 0, ty: 0,
        flash: t >= land ? Math.max(0, 1 - (t - land) * 10) : 0,
        impact: t >= land ? Math.max(0, 1 - (t - land) * 4.2) : 0,
        gloss: t < 0.34 ? -1 : ((t - 0.34) * 0.9 % 1.25),
        hue: 0,
        shakeX: Math.sin(t * 240) * 13 * sh,
        shakeY: Math.cos(t * 210) * 10 * sh,
        threeD: false,
        alpha, dim, rainbowAmt,
        boost: { halo: 1.25, focus: 1 + 0.6 * Math.max(0, 1 - Math.abs(t - 0.20) * 6), sparkle: 1.25, coins: 1.35 }
      };
    }
  },
  static: {
    pose: () => ({ scale: 1, rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0, flash: 0, impact: 0, gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: false, boost: {} })
  },
  cutin: {
    pose: (t) => {
      const land = 0.42;
      if (t < land) {
        const k = t / land, e = eoc(k);
        return { scale: 0.04 + 1.16 * e, rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0, flash: 0, impact: 0, gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: false, boost: { focus: 1.25 } };
      }
      const k = (t - land) / (1 - land);
      const sh = Math.max(0, 1 - k * 2.6);
      return {
        scale: 1.20 - 0.20 * eoBack(Math.min(1, k * 3), 2.2),
        rotY: 0, rotX: 0, rotZ: 0,
        tx: Math.sin(k * 120) * 13 * sh, ty: Math.cos(k * 95) * 9 * sh,
        flash: Math.max(0, 1 - k * 7), impact: Math.max(0, 1 - k * 3.2),
        gloss: -1, hue: 0, shakeX: Math.sin(k * 200) * 10 * sh, shakeY: Math.cos(k * 170) * 8 * sh,
        threeD: false, boost: {}
      };
    }
  },
  spin3d: {
    pose: (t) => {
      const land = 0.66;
      if (t < land) {
        const k = t / land, e = eoc(k);
        return {
          scale: 0.28 + 0.72 * e, rotY: -Math.PI * 2 * (1 - e), rotX: 0.12 * (1 - e), rotZ: 0,
          tx: 0, ty: 0, flash: 0, impact: 0, gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: true, boost: {}
        };
      }
      const k = (t - land) / (1 - land);
      return {
        scale: 1 + 0.045 * Math.sin(k * Math.PI),
        rotY: 0.07 * Math.sin(k * 16) * Math.exp(-k * 4),
        rotX: 0.02 * Math.sin(k * 11) * Math.exp(-k * 3),
        rotZ: 0, tx: 0, ty: 0,
        flash: Math.max(0, 1 - k * 8), impact: Math.max(0, 1 - k * 3.5),
        gloss: -1, hue: 0,
        shakeX: Math.sin(k * 180) * 9 * Math.max(0, 1 - k * 4), shakeY: Math.cos(k * 150) * 7 * Math.max(0, 1 - k * 4),
        threeD: true, boost: {}
      };
    }
  },
  zoom: {
    pose: (t) => {
      if (t < 0.52) {
        const k = t / 0.52;
        return { scale: 0.14 + 1.26 * eoc(k), rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0, flash: 0, impact: 0, gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: false, boost: { focus: 1 + k } };
      }
      if (t < 0.70) {
        const k = (t - 0.52) / 0.18;
        return { scale: 1.40 - 0.40 * eoBack(k, 2.4), rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0, flash: Math.max(0, 1 - k * 5), impact: Math.max(0, 1 - k * 2.2), gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: false, boost: {} };
      }
      const k = (t - 0.70) / 0.30;
      return { scale: 1 + 0.03 * Math.sin(k * Math.PI * 3), rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0, flash: 0, impact: 0, gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: false, boost: {} };
    }
  },
  shake: {
    pose: (t) => {
      const k = t;
      return {
        scale: 1.02 + 0.03 * Math.sin(t * 20),
        rotY: 0, rotX: 0, rotZ: 0.02 * Math.sin(t * 31),
        tx: Math.sin(t * 210) * 6, ty: Math.cos(t * 190) * 5,
        flash: t < 0.06 ? (1 - t / 0.06) * 0.8 : 0,
        impact: t < 0.12 ? 1 - t / 0.12 : 0,
        gloss: -1, hue: 0,
        shakeX: Math.sin(t * 260) * 7, shakeY: Math.cos(t * 230) * 6,
        threeD: false, boost: { thunder: 1.35 }
      };
    }
  },
  sparkle: {
    pose: (t) => ({
      scale: 1 + 0.02 * Math.sin(t * Math.PI * 4),
      rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0, flash: 0, impact: 0,
      gloss: (t * 1.5) % 1.3 - 0.15,
      hue: 0, shakeX: 0, shakeY: 0, threeD: false,
      boost: { halo: 1.2, sparkle: 1.3 }
    })
  },
  fire: {
    pose: (t) => ({
      scale: 1.02 + 0.045 * Math.sin(t * Math.PI * 5),
      rotY: 0, rotX: 0, rotZ: 0,
      tx: Math.sin(t * 9) * 2, ty: -3 + Math.sin(t * 12) * 2,
      flash: t < 0.05 ? (1 - t / 0.05) : 0, impact: t < 0.1 ? 1 - t / 0.1 : 0,
      gloss: -1, hue: 0, shakeX: 0, shakeY: 0, threeD: false,
      boost: { flame: 1.35, halo: 1.1 }
    })
  },
  rainbow: {
    pose: (t) => ({
      scale: 1 + 0.055 * Math.sin(t * Math.PI * 4),
      rotY: 0, rotX: 0, rotZ: 0, tx: 0, ty: 0,
      flash: 0, impact: 0, gloss: (t * 1.4) % 1.3 - 0.15,
      hue: 0, rainbow: true,
      shakeX: 0, shakeY: 0, threeD: false,
      boost: { halo: 1.3, sparkle: 1.2, focus: 1.1 }
    })
  }
};

/* =========================================================
   frame render
========================================================= */
const sceneCache = new Map();

function sceneKey(phrase, o) {
  return [phrase, o.style, o.font, o.jump, o.border, o.slant, o.angle, o.depth, o.size, o.seed,
    o.colorOver.top, o.colorOver.bottom, o.colorOver.rim, o.colorOver.outer, o.colorOver.effect].join("|");
}
function getScene(phrase, o) {
  const k = sceneKey(phrase, o);
  let s = sceneCache.get(k);
  if (!s) {
    s = buildSprite(phrase, o);
    if (sceneCache.size > 24) sceneCache.clear();
    sceneCache.set(k, s);
    if (s) s.key = k;
  }
  return s;
}

function effectiveFx(o, pose) {
  const e = {};
  FX_DEF.forEach(f => {
    const src = (o.effects && o.effects[f.key]) || { on: false, s: 0 };
    e[f.key] = { on: !!src.on, s: src.s || 0 };
  });
  const b = pose.boost || {};
  for (const k in b) {
    e[k] = e[k] || { on: true, s: 70 };
    e[k].on = true;
    e[k].s = Math.min(100, e[k].s * b[k] + 10);
  }
  if (o.motion === "shake") { e.thunder.on = true; e.thunder.s = Math.max(e.thunder.s, 80); }
  if (o.motion === "fire") { e.flame.on = true; e.flame.s = Math.max(e.flame.s, 85); }
  if (o.motion === "sparkle") { e.halo.on = true; e.sparkle.on = true; e.sparkle.s = Math.max(e.sparkle.s, 85); }
  if (o.motion === "rainbow") { e.halo.on = true; e.halo.s = Math.max(e.halo.s, 70); }
  if (o.motion === "cutin" || o.motion === "zoom" || o.motion === "spin3d") { e.focus.on = true; }
  if (o.motion === "story") {
    e.focus = e.focus || { on: true, s: 80 }; e.focus.on = true; e.focus.s = Math.max(e.focus.s, 80);
    e.halo = e.halo || { on: true, s: 70 }; e.halo.on = true; e.halo.s = Math.max(e.halo.s, 70);
    e.coins = e.coins || { on: true, s: 85 }; e.coins.on = true; e.coins.s = Math.max(e.coins.s, 85);
  }
  return e;
}

/* ストーリーは最低3秒で見せる（ループのつなぎ目を保つ） */
function durOf(o) {
  const d = (o && o.dur) || 2;
  return (o && o.motion === "story") ? Math.max(3, d) : d;
}

function drawSpritePosed(ctx, S, W, H, pose, alpha) {
  const sc = pose.scale;
  if (pose.threeD && (Math.abs(pose.rotY) > 0.02 || Math.abs(pose.rotX) > 0.02)) {
    draw3D(ctx, S, W, H, pose);
    return;
  }
  ctx.save();
  ctx.globalAlpha = alpha === undefined ? 1 : alpha;
  ctx.translate(W / 2 + pose.tx, H / 2 + pose.ty);
  if (pose.rotZ) ctx.rotate(pose.rotZ);
  ctx.scale(sc, sc);
  ctx.drawImage(S.cv, -S.w / 2, -S.h / 2, S.w, S.h);
  ctx.restore();
}

function draw3D(ctx, S, W, H, pose) {
  const dist = 1500;
  const proj = (x, y, z) => {
    let x1 = x * Math.cos(pose.rotY) + z * Math.sin(pose.rotY);
    let z1 = -x * Math.sin(pose.rotY) + z * Math.cos(pose.rotY);
    let y1 = y * Math.cos(pose.rotX) - z1 * Math.sin(pose.rotX);
    let z2 = y * Math.sin(pose.rotX) + z1 * Math.cos(pose.rotX);
    const f = dist / (dist + z2);
    return [W / 2 + pose.tx + x1 * f * pose.scale, H / 2 + pose.ty + y1 * f * pose.scale];
  };
  const dep = S.depth;
  if (dep > 2) {
    const layers = clamp(Math.round(dep / 3), 2, 9);
    for (let i = layers; i >= 1; i--) {
      const z = -dep * i / layers;
      warp(ctx, S.side, S.w, S.h, S.PIX, (x, y) => proj(x, y, z), 4, 3, W, H);
    }
  }
  warp(ctx, S.cv, S.w, S.h, S.PIX, (x, y) => proj(x, y, 0), 9, 6, W, H);
}

function warp(ctx, tex, tw, th, pix, proj, cols, rows, W, H) {
  const cw = tw / cols, ch = th / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x0 = -tw / 2 + i * cw, y0 = -th / 2 + j * ch;
      const p00 = proj(x0, y0), p10 = proj(x0 + cw, y0), p11 = proj(x0 + cw, y0 + ch), p01 = proj(x0, y0 + ch);
      const minX = Math.min(p00[0], p10[0], p11[0], p01[0]);
      const maxX = Math.max(p00[0], p10[0], p11[0], p01[0]);
      const minY = Math.min(p00[1], p10[1], p11[1], p01[1]);
      const maxY = Math.max(p00[1], p10[1], p11[1], p01[1]);
      if (maxX < -W * 0.1 || minX > W * 1.1 || maxY < -H * 0.1 || minY > H * 1.1) continue;
      if ((maxX - minX) < 0.4 || (maxY - minY) < 0.4) continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p00[0], p00[1]); ctx.lineTo(p10[0], p10[1]); ctx.lineTo(p11[0], p11[1]); ctx.lineTo(p01[0], p01[1]);
      ctx.closePath();
      ctx.clip();
      const a = (p10[0] - p00[0]) / cw, b = (p10[1] - p00[1]) / cw;
      const c = (p01[0] - p00[0]) / ch, d = (p01[1] - p00[1]) / ch;
      ctx.transform(a, b, c, d, p00[0], p00[1]);
      ctx.drawImage(tex, i * cw * pix, j * ch * pix, cw * pix + 1, ch * pix + 1, 0, 0, cw + 0.6, ch + 0.6);
      ctx.restore();
    }
  }
}

let glossCanvas = null;
function drawWithGloss(ctx, S, W, H, pose) {
  if (!glossCanvas || glossCanvas.width !== ctx.canvas.width || glossCanvas.height !== ctx.canvas.height) {
    glossCanvas = cv2d(ctx.canvas.width, ctx.canvas.height);
  }
  const g = glossCanvas.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, glossCanvas.width, glossCanvas.height);
  g.setTransform(ctx.getTransform());
  // draw sprite only
  const p2 = Object.assign({}, pose, { rotY: 0, rotX: 0, threeD: false });
  drawSpritePosed(g, S, W, H, p2, 1);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  const p = pose.gloss;
  const x0 = -W * 0.3 + p * W * 1.6;
  const band = g.createLinearGradient(x0 - W * 0.22, 0, x0 + W * 0.22, H * 1.2);
  band.addColorStop(0, "rgba(255,255,255,0)");
  band.addColorStop(0.40, "rgba(255,255,255,0)");
  band.addColorStop(0.50, "rgba(255,255,255,0.92)");
  band.addColorStop(0.60, "rgba(255,255,255,0)");
  band.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = band;
  g.fillRect(0, 0, glossCanvas.width, glossCanvas.height);
  g.globalCompositeOperation = "source-over";
  ctx.drawImage(glossCanvas, 0, 0, W, H);
}

function rainbowOverlay(ctx, S, W, H, pose, T) {
  if (!glossCanvas || glossCanvas.width !== ctx.canvas.width || glossCanvas.height !== ctx.canvas.height) {
    glossCanvas = cv2d(ctx.canvas.width, ctx.canvas.height);
  }
  const g = glossCanvas.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, glossCanvas.width, glossCanvas.height);
  g.setTransform(ctx.getTransform());
  drawSpritePosed(g, S, W, H, Object.assign({}, pose, { rotY: 0, rotX: 0, threeD: false }), 1);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-in";
  const off = (T * 0.55) % 1;
  const ang = 55 * DEG;
  const L = Math.hypot(W, H);
  const grad = g.createLinearGradient(W / 2 - Math.cos(ang) * L, H / 2 - Math.sin(ang) * L,
                                      W / 2 + Math.cos(ang) * L, H / 2 + Math.sin(ang) * L);
  for (let i = 0; i <= 7; i++) {
    const idx = (i + Math.floor(off * 7)) % 7;
    grad.addColorStop(clamp(i / 7 + off % (1 / 7), 0, 1), RAINBOW7[idx]);
  }
  g.fillStyle = grad; g.fillRect(0, 0, glossCanvas.width, glossCanvas.height);
  g.globalCompositeOperation = "source-over";
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(glossCanvas, 0, 0, W, H);
  ctx.restore();
}

let softMask = null;
function withRadialMask(ctx, W, H, drawFn, hard) {
  const pw = ctx.canvas.width, ph = ctx.canvas.height;
  if (!softMask || softMask.width !== pw || softMask.height !== ph) {
    softMask = cv2d(pw, ph);
  }
  const t = softMask.getContext("2d");
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = "source-over";
  t.clearRect(0, 0, pw, ph);
  t.setTransform(ctx.getTransform());
  drawFn(t);
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = "destination-in";
  const cx = pw / 2, cy = ph / 2, R = Math.hypot(pw, ph) * 0.5;
  const g = t.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(hard || 0.7, "rgba(0,0,0,1)");
  g.addColorStop(0.9, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  t.fillStyle = g;
  t.fillRect(0, 0, pw, ph);
  t.globalCompositeOperation = "source-over";
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(softMask, 0, 0);
  ctx.restore();
}

function renderFrame(phrase, o, t, fr, target, ss) {
  const sz = SIZES[o.size] || SIZES.stamp;
  const W = sz.w, H = sz.h;
  ss = ss || 2;
  const cv = target || cv2d(W * ss, H * ss);
  const ctx = cv.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(ss, 0, 0, ss, 0, 0);
  ctx.lineJoin = "round";

  const S = getScene(phrase, o);
  if (!S) return cv;

  const m = MOTIONS[o.motion] || MOTIONS.static;
  const pose = m.pose(t, o);
  const fx = effectiveFx(o, pose);
  const T = t * durOf(o);
  const rk = (k) => mulberry32(((o.seed * 2654435761) ^ (fr * 7919) ^ (k * 40503)) >>> 0);

  ctx.save();
  ctx.translate(pose.shakeX || 0, pose.shakeY || 0);

  if (fx.halo.on || fx.focus.on || fx.flame.on || fx.shock.on) {
    withRadialMask(ctx, W, H, (cx2) => {
      if (fx.halo.on) fxHalo(cx2, W, H, rk(1), fx.halo.s / 100, T);
      if (fx.focus.on) fxFocus(cx2, W, H, rk(2), fx.focus.s / 100, T, pose);
      if (fx.flame.on) fxFlame(cx2, W, H, rk(3), fx.flame.s / 100, T, pose);
      if (fx.shock.on) fxShock(cx2, W, H, rk(4), fx.shock.s / 100, T, pose);
    }, 0.80);
  }
  if (fx.thunder.on) fxThunder(ctx, W, H, rk(5), fx.thunder.s / 100, T, "back", pose);

  if (pose.flash > 0) drawFlash(ctx, W, H, clamp(pose.flash * 0.92, 0, 1), S.pal);
  if (pose.impact > 0) fxImpact(ctx, W, H, pose.impact, S.pal);

  // text
  const al = pose.alpha === undefined ? 1 : pose.alpha;
  if (al > 0.002) {
    if (pose.gloss >= 0 && al >= 0.999) drawWithGloss(ctx, S, W, H, pose);
    else drawSpritePosed(ctx, S, W, H, pose, al);
  }

  if (o.motion === "rainbow") rainbowOverlay(ctx, S, W, H, pose, T);
  if (pose.rainbowAmt > 0.01) {
    rainbowRim(ctx, S, W, H, pose, pose.rainbowAmt * al);
    rainbowOverlay(ctx, S, W, H, pose, T);
  }

  if (fx.coins.on) fxCoins(ctx, W, H, mulberry32(((o.seed * 2654435761) ^ 0x8f31a5) >>> 0), (fx.coins.s / 100) * (pose.boost && pose.boost.coins ? 1 : 1), T);
  if (fx.ice.on) fxIce(ctx, W, H, mulberry32(((o.seed * 2654435761) ^ 0x1ce77) >>> 0), fx.ice.s / 100, T);

  if (fx.sparkle.on) fxSparkle(ctx, W, H, rk(6), fx.sparkle.s / 100, T);
  if (fx.thunder.on) fxThunder(ctx, W, H, rk(7), (fx.thunder.s / 100) * 0.32, T, "front", pose);

  if (pose.flash > 0) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    drawFlash(ctx, W, H, clamp(pose.flash, 0, 1), S.pal);
    ctx.restore();
  }

  if (pose.dim > 0.002) {
    ctx.save();
    ctx.fillStyle = "rgba(5,2,10," + clamp(pose.dim, 0, 1) + ")";
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.restore();
  }

  ctx.restore();
  return cv;
}

/* =========================================================
   APNG encoder (pure JS)
========================================================= */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(u8) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const tb = new Uint8Array(4);
  for (let i = 0; i < 4; i++) tb[i] = type.charCodeAt(i);
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(tb, 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function readChunks(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 8; const out = [];
  while (p + 8 <= u8.length) {
    const len = dv.getUint32(p);
    const type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
    out.push({ type, data: u8.subarray(p + 8, p + 8 + len) });
    p += 12 + len;
    if (type === "IEND") break;
  }
  return out;
}
function pngBytes(canvas) {
  return new Promise((res, rej) => {
    canvas.toBlob(b => {
      if (!b) return rej(new Error("toBlob failed"));
      b.arrayBuffer().then(a => res(new Uint8Array(a)));
    }, "image/png");
  });
}

function buildAPNG(frameDatas, delays, loops) {
  const parts = [];
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  parts.push(sig);

  const first = readChunks(frameDatas[0]);
  const ihdr = first.find(c => c.type === "IHDR");
  const idats = first.filter(c => c.type === "IDAT");
  const w = new DataView(ihdr.data.buffer, ihdr.data.byteOffset, ihdr.data.byteLength).getUint32(0);
  const h = new DataView(ihdr.data.buffer, ihdr.data.byteOffset, ihdr.data.byteLength).getUint32(4);

  parts.push(chunk("IHDR", ihdr.data));

  const actl = new Uint8Array(8);
  const adv = new DataView(actl.buffer);
  adv.setUint32(0, frameDatas.length);
  adv.setUint32(4, loops);
  parts.push(chunk("acTL", actl));

  let seq = 0;
  // first frame
  parts.push(chunk("fcTL", fctlData(seq++, w, h, delays[0])));
  idats.forEach(c => parts.push(chunk("IDAT", c.data)));

  for (let i = 1; i < frameDatas.length; i++) {
    const ch = readChunks(frameDatas[i]);
    parts.push(chunk("fcTL", fctlData(seq++, w, h, delays[i])));
    const ids = ch.filter(c => c.type === "IDAT");
    let payload;
    let total = ids.reduce((s, c) => s + c.data.length, 0);
    payload = new Uint8Array(4 + total);
    const pv = new DataView(payload.buffer);
    pv.setUint32(0, seq++);
    let off = 4;
    ids.forEach(c => { payload.set(c.data, off); off += c.data.length; });
    parts.push(chunk("fdAT", payload));
  }
  parts.push(chunk("IEND", new Uint8Array(0)));

  let size = 0;
  parts.forEach(p => size += p.length);
  const out = new Uint8Array(size);
  let o2 = 0;
  parts.forEach(p => { out.set(p, o2); o2 += p.length; });
  return out;
}
function fctlData(seq, w, h, delayMs) {
  const d = new Uint8Array(26);
  const v = new DataView(d.buffer);
  v.setUint32(0, seq);
  v.setUint32(4, w);
  v.setUint32(8, h);
  v.setUint32(12, 0);
  v.setUint32(16, 0);
  v.setUint16(20, Math.max(1, Math.round(delayMs)));
  v.setUint16(22, 1000);
  v.setUint8(24, 0); // dispose: none
  v.setUint8(25, 0); // blend: source
  return d;
}

/* =========================================================
   ZIP (store)
========================================================= */
function makeZip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | ((now.getSeconds() / 2) | 0)) & 0xFFFF;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;

  files.forEach(f => {
    const nameB = enc.encode(f.name);
    const crc = crc32(f.data);
    const lh = new Uint8Array(30 + nameB.length);
    const d = new DataView(lh.buffer);
    d.setUint32(0, 0x04034b50, true);
    d.setUint16(4, 20, true); d.setUint16(6, 0x0800, true); d.setUint16(8, 0, true);
    d.setUint16(10, dosTime, true); d.setUint16(12, dosDate, true);
    d.setUint32(14, crc, true); d.setUint32(18, f.data.length, true); d.setUint32(22, f.data.length, true);
    d.setUint16(26, nameB.length, true); d.setUint16(28, 0, true);
    lh.set(nameB, 30);
    parts.push(lh, f.data);

    const ch = new Uint8Array(46 + nameB.length);
    const c = new DataView(ch.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true);
    c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true);
    c.setUint16(28, nameB.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true);
    c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true);
    c.setUint32(42, offset, true);
    ch.set(nameB, 46);
    central.push(ch);

    offset += lh.length + f.data.length;
  });

  let cdSize = 0;
  central.forEach(c => cdSize += c.length);
  const eocd = new Uint8Array(22);
  const e = new DataView(eocd.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  e.setUint16(20, 0, true);

  return new Blob(parts.concat(central, [eocd]), { type: "application/zip" });
}

/* =========================================================
   TSV
========================================================= */
const COLOR_ALIAS = {
  gold: "gold", "金": "gold", "ゴールド": "gold", "きん": "gold", "きんいろ": "gold",
  rainbow: "rainbow", "虹": "rainbow", "レインボー": "rainbow", "にじ": "rainbow",
  red: "red", "赤": "red", "レッド": "red", "灼熱": "red", "あか": "red",
  blue: "blue", "青": "blue", "ブルー": "blue", "サイバー": "blue", "あお": "blue",
  purple: "purple", "紫": "purple", "パープル": "purple", "プレミア": "purple", "むらさき": "purple",
  green: "green", "緑": "green", "グリーン": "green", "みどり": "green", "エメラルド": "green",
  zencho: "zencho", "5000兆円": "zencho", "5000兆円風": "zencho", "5000兆": "zencho", "5000": "zencho", "ごせんちょう": "zencho",
  hyouka: "hyouka", "絶望アイス": "hyouka", "絶望": "hyouka", "アイス": "hyouka", "ぜつぼう": "hyouka"
};
const MOTION_ALIAS = {
  static: "static", "静止": "static", "なし": "static", "そのまま": "static", "停止": "static",
  cutin: "cutin", "カットイン": "cutin", "衝撃": "cutin", "ズドン": "cutin",
  spin3d: "spin3d", "spin": "spin3d", "3d": "spin3d", "3d回転": "spin3d", "回転": "spin3d", "スピン": "spin3d",
  zoom: "zoom", "ズーム": "zoom", "ズームアップ": "zoom", "拡大": "zoom",
  shake: "shake", "激震": "shake", "震え": "shake", "揺れ": "shake",
  sparkle: "sparkle", "キラッと": "sparkle", "キラ": "sparkle", "光沢": "sparkle",
  fire: "fire", "炎上": "fire", "炎": "fire", "ファイヤ": "fire",
  rainbow: "rainbow", "レインボー": "rainbow", "虹": "rainbow", "大当り": "rainbow", "大当たり": "rainbow"
};
const FX_ALIAS = {
  thunder: "thunder", "稲妻": "thunder", "サンダー": "thunder", "雷": "thunder", "⚡": "thunder",
  focus: "focus", "集中線": "focus", "集中": "focus", "💥": "focus",
  sparkle: "sparkle", "キラキラ": "sparkle", "閃光": "sparkle", "キラキラ閃光": "sparkle", "✨": "sparkle",
  flame: "flame", "炎": "flame", "炎オーラ": "flame", "オーラ": "flame", "🔥": "flame", "火": "flame",
  halo: "halo", "後光": "halo", "放射光": "halo", "サンバースト": "halo", "☀️": "halo", "☀": "halo",
  shock: "shock", "衝撃波": "shock", "飛び散り": "shock", "破片": "shock", "💨": "shock"
};

function parseColorCell(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  const hexes = s.match(/#[0-9a-fA-F]{3,8}/g);
  if (hexes && hexes.length >= 2) {
    return { custom: true, top: hexes[0], bottom: hexes[1], rim: null, outer: null, effect: null };
  }
  if (hexes && hexes.length === 1) {
    const c = hx(hexes[0]);
    return { custom: true, top: hex(light(c, 0.55)), bottom: hex(dark(c, 0.30)), rim: null, outer: hex(dark(c, 0.75)), effect: hex(c) };
  }
  const key = COLOR_ALIAS[s.toLowerCase()] || COLOR_ALIAS[s];
  if (key) return { style: key };
  return null;
}
function parseMotionCell(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  return MOTION_ALIAS[s.toLowerCase()] || MOTION_ALIAS[s] || null;
}
const FONT_ALIAS = {
  reggae: "reggae", "パチンコ勢い": "reggae", "パチンコ": "reggae", "勢い": "reggae", "いきおい": "reggae",
  dela: "dela", "超極太": "dela", "極太": "dela", "極太ゴシック": "dela", "ゴシック": "dela",
  mochi: "mochi", "極太ポップ": "mochi", "ポップ": "mochi", "丸ゴシック": "mochi",
  rock: "rock", "ラウンド筆": "rock", "ラウンド": "rock", "手書き": "rock",
  kaisei: "kaisei", "筆文字": "kaisei", "筆": "kaisei", "明朝": "kaisei", "極太明朝": "kaisei",
  noto: "noto", "ゴシック900": "noto", "端末": "noto", "システム": "noto"
};
function parseFontCell(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  return FONT_ALIAS[s.toLowerCase()] || FONT_ALIAS[s] || null;
}
function parseFxCell(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (/^(全部|all|全部盛り|max|フル)$/.test(low)) return { all: true };
  if (/^(なし|none|off|無し|0)$/.test(low)) return { none: true };
  const parts = s.split(/[+,、・|｜／\/]+/).map(x => x.trim()).filter(Boolean);
  const out = {};
  for (const p of parts) {
    const k = FX_ALIAS[p.toLowerCase()] || FX_ALIAS[p];
    if (k) out[k] = true;
  }
  return Object.keys(out).length ? { on: out } : null;
}

const ROT_MOTIONS = ["cutin", "spin3d", "zoom", "rainbow", "shake", "sparkle", "fire"];
const ROT_STYLES = ["gold", "rainbow", "red", "blue", "purple", "green"];
const ROT_FX = [
  { thunder: 1, focus: 1 },
  { sparkle: 1, halo: 1 },
  { focus: 1, shock: 1 },
  { flame: 1, halo: 1 },
  { thunder: 1, sparkle: 1, shock: 1 },
  { focus: 1, thunder: 1, flame: 1 }
];

function parseTSV(txt) {
  const lines = String(txt || "").split(/\r?\n/).filter(l => l.trim().length);
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const cells = lines[i].split("\t");
    if (i === 0 && cells.length >= 2 && /^(文字|テキスト|text|word|phrase|label|ワード)$/i.test(cells[0].trim())) continue;
    const raw = cells[0] || "";
    let text = raw.replace(/\\n/g, "\n").replace(/[／\/]/g, "\n").trim();
    if (!text) continue;
    const color = parseColorCell(cells[1]);
    const motion = parseMotionCell(cells[2]);
    const fx = parseFxCell(cells[3]);
    const name = (cells[4] || "").trim();
    const font = parseFontCell(cells[5]);
    rows.push({ text, color, motion, fx, name, font });
    if (rows.length >= 40) break;
  }
  return rows;
}

function resolveRow(row, idx, o) {
  let style = o.style;
  let colorOver = Object.assign({}, o.colorOver);
  if (row.color) {
    if (row.color.style) { style = row.color.style; colorOver = { top: "", bottom: "", rim: "", outer: "", effect: "" }; }
    else if (row.color.custom) {
      colorOver = {
        top: row.color.top || "",
        bottom: row.color.bottom || "",
        rim: row.color.rim || "",
        outer: row.color.outer || "",
        effect: row.color.effect || o.colorOver.effect || ""
      };
    }
  } else if (o.autoRotate) {
    style = ROT_STYLES[idx % ROT_STYLES.length];
    colorOver = { top: "", bottom: "", rim: "", outer: "", effect: "" };
  }
  let motion = row.motion || (o.autoRotate ? ROT_MOTIONS[idx % ROT_MOTIONS.length] : o.motion);

  let effects = Object.assign({}, o.effects);
  if (row.fx) {
    if (row.fx.all) effects = JSON.parse(JSON.stringify(FX_SETS.all));
    else if (row.fx.none) effects = { thunder: { on: false, s: 0 }, focus: { on: false, s: 0 }, sparkle: { on: false, s: 0 }, flame: { on: false, s: 0 }, halo: { on: false, s: 0 }, shock: { on: false, s: 0 } };
    else {
      const ex = { thunder: { on: false, s: 0 }, focus: { on: false, s: 0 }, sparkle: { on: false, s: 0 }, flame: { on: false, s: 0 }, halo: { on: false, s: 0 }, shock: { on: false, s: 0 } };
      for (const k in row.fx.on) ex[k] = { on: true, s: 80 };
      effects = ex;
    }
  } else if (o.autoRotate) {
    const set = ROT_FX[idx % ROT_FX.length];
    const ex = { thunder: { on: false, s: 0 }, focus: { on: false, s: 0 }, sparkle: { on: false, s: 0 }, flame: { on: false, s: 0 }, halo: { on: false, s: 0 }, shock: { on: false, s: 0 } };
    for (const k in set) ex[k] = { on: true, s: 75 + (idx * 7) % 20 };
    effects = ex;
  }
  return Object.assign({}, o, { style, colorOver, motion, effects, font: row.font || o.font });
}

/* =========================================================
   export helpers
========================================================= */
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
}
let toastTimer = 0;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), 2200);
}
const yieldUI = () => new Promise(r => setTimeout(r, 0));

function quantize(cv, step, aStep) {
  const c = cv.getContext("2d");
  const img = c.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 12) { d[i + 3] = 0; continue; }
    d[i] = Math.round(d[i] / step) * step;
    d[i + 1] = Math.round(d[i + 1] / step) * step;
    d[i + 2] = Math.round(d[i + 2] / step) * step;
    d[i + 3] = Math.round(d[i + 3] / aStep) * aStep;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/* ---------- indexed (palette) PNG / APNG ---------- */
async function deflateBytes(u8) {
  if (typeof CompressionStream === "undefined") return null;
  const cs = new CompressionStream("deflate");
  const stream = new Blob([u8]).stream().pipeThrough(cs);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

function medianCutPalette(samples, maxColors) {
  const rng = (box) => {
    let mn = [255, 255, 255, 255], mx = [0, 0, 0, 0];
    for (const p of box) for (let k = 0; k < 4; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; }
    let best = -1, ch = 0;
    for (let k = 0; k < 4; k++) { const d = mx[k] - mn[k]; if (d > best) { best = d; ch = k; } }
    return { range: best, ch };
  };
  let boxes = [samples];
  while (boxes.length < maxColors) {
    let bi = -1, best = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].length < 2) continue;
      const r = rng(boxes[i]);
      if (r.range > best) { best = r.range; bi = i; }
    }
    if (bi < 0 || best <= 0) break;
    const b = boxes[bi], r = rng(b);
    b.sort((p, q) => p[r.ch] - q[r.ch]);
    const mid = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
  }
  const out = [];
  for (const b of boxes) {
    if (!b.length) continue;
    let r = 0, g = 0, bl = 0, a = 0;
    for (const p of b) { r += p[0]; g += p[1]; bl += p[2]; a += p[3]; }
    const n = b.length;
    out.push([Math.round(r / n), Math.round(g / n), Math.round(bl / n), Math.round(a / n)]);
  }
  return out;
}

function buildPalette(imageDatas, maxColors) {
  const samples = [];
  // フレーム全体から均等に色を拾う（先頭フレームの暗転だけでパレットが埋まらないように）
  const per = Math.max(1, Math.floor(60000 / Math.max(1, imageDatas.length)));
  for (const img of imageDatas) {
    const d = img.data;
    const px = d.length / 4;
    const step = Math.max(1, Math.floor(px / per));
    for (let p = 0; p < px; p += step) {
      const i = p * 4;
      if (d[i + 3] < 8) continue;
      samples.push([d[i], d[i + 1], d[i + 2], d[i + 3]]);
    }
  }
  const pal = [[0, 0, 0, 0]].concat(medianCutPalette(samples, maxColors - 1));
  return pal;
}

function mapToIndices(img, pal, cache) {
  const d = img.data, w = img.width, h = img.height;
  const idx = new Uint8Array(w * h);
  const P = pal.length;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const a = d[i + 3];
    if (a < 8) { idx[p] = 0; continue; }
    const key = ((d[i] >> 3) << 12) | ((d[i + 1] >> 3) << 7) | ((d[i + 2] >> 3) << 2) | (a >> 6);
    let id = cache.get(key);
    if (id === undefined) {
      let best = 1e12, bi = 0;
      for (let k = 1; k < P; k++) {
        const q = pal[k];
        const dr = d[i] - q[0], dg = d[i + 1] - q[1], db = d[i + 2] - q[2], da = a - q[3];
        const dist = dr * dr * 3 + dg * dg * 6 + db * db * 2 + da * da * 4;
        if (dist < best) { best = dist; bi = k; }
      }
      id = bi;
      cache.set(key, id);
    }
    idx[p] = id;
  }
  return idx;
}

async function indexedScanlines(img, pal, cache) {
  const w = img.width, h = img.height;
  const idx = mapToIndices(img, pal, cache);
  const raw = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;
    raw.set(idx.subarray(y * w, y * w + w), y * (w + 1) + 1);
  }
  const z = await deflateBytes(raw);
  return z;
}

async function buildIndexedAPNG(imageDatas, w, h, delays, loops) {
  const pal = buildPalette(imageDatas, 250);
  const cache = new Map();
  const zs = [];
  for (const img of imageDatas) zs.push(await indexedScanlines(img, pal, cache));

  const parts = [];
  parts.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));

  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w); v.setUint32(4, h);
  ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  parts.push(chunk("IHDR", ihdr));

  const plte = new Uint8Array(pal.length * 3);
  pal.forEach((c, i) => { plte[i * 3] = c[0]; plte[i * 3 + 1] = c[1]; plte[i * 3 + 2] = c[2]; });
  parts.push(chunk("PLTE", plte));

  let lastAlpha = 255;
  for (let i = 0; i < pal.length; i++) if (pal[i][3] !== 255) lastAlpha = i;
  if (lastAlpha >= 0) {
    const trns = new Uint8Array(lastAlpha + 1);
    for (let i = 0; i <= lastAlpha; i++) trns[i] = pal[i][3];
    parts.push(chunk("tRNS", trns));
  }

  const actl = new Uint8Array(8);
  new DataView(actl.buffer).setUint32(0, imageDatas.length);
  new DataView(actl.buffer).setUint32(4, loops);
  parts.push(chunk("acTL", actl));

  let seq = 0;
  parts.push(chunk("fcTL", fctlData(seq++, w, h, delays[0])));
  parts.push(chunk("IDAT", zs[0]));
  for (let i = 1; i < zs.length; i++) {
    parts.push(chunk("fcTL", fctlData(seq++, w, h, delays[i])));
    const payload = new Uint8Array(4 + zs[i].length);
    new DataView(payload.buffer).setUint32(0, seq++);
    payload.set(zs[i], 4);
    parts.push(chunk("fdAT", payload));
  }
  parts.push(chunk("IEND", new Uint8Array(0)));

  let size = 0;
  parts.forEach(p => size += p.length);
  const out = new Uint8Array(size);
  let o = 0;
  parts.forEach(p => { out.set(p, o); o += p.length; });
  return out;
}

function imageDataOf(cv) {
  return cv.getContext("2d").getImageData(0, 0, cv.width, cv.height);
}

async function makeAPNGFor(o, phrase) {
  const animO = Object.assign({}, o, { size: "anim" });
  const sz = SIZES.anim;
  const dur = durOf(o);
  const fps = o.fps || 12;
  const loops = o.loops || 1;
  const n = clamp(Math.round(dur * fps), 4, 30);

  const canvases = [];
  for (let i = 0; i < n; i++) {
    const c = renderFrame(phrase, animO, i / n, i, null, 1.5);
    canvases.push(downscale(c, sz.w, sz.h));
    if (i % 4 === 3) await yieldUI();
  }
  let datas = canvases.map(imageDataOf);
  let bytes = await buildIndexedAPNG(datas, sz.w, sz.h, datas.map(() => Math.round((dur * 1000) / datas.length)), loops);

  let guard = 0;
  while (bytes.length > 950000 && datas.length > 6 && guard < 4) {
    const k = Math.max(6, Math.floor(datas.length * 0.75));
    const keep = [];
    for (let i = 0; i < k; i++) keep.push(Math.round(i * (datas.length - 1) / (k - 1)));
    datas = Array.from(new Set(keep)).map(i => datas[i]);
    bytes = await buildIndexedAPNG(datas, sz.w, sz.h, datas.map(() => Math.round((dur * 1000) / datas.length)), loops);
    guard++;
  }
  return { bytes, frames: datas.length, size: bytes.length, dur };
}

/* 240x240 square APNG for LINE main.png */
async function makeSquareAPNG(o, phrase, side) {
  const animO = Object.assign({}, o, { size: "anim" });
  const dur = durOf(o), fps = o.fps || 12, loops = o.loops || 1;
  const n = clamp(Math.round(dur * fps), 4, 24);
  const datas = [];
  for (let i = 0; i < n; i++) {
    const c = renderFrame(phrase, animO, i / n, i, null, 1.5);
    const small = downscale(c, SIZES.anim.w, SIZES.anim.h);
    datas.push(imageDataOf(fitCanvas(small, side, side)));
    if (i % 4 === 3) await yieldUI();
  }
  let bytes = await buildIndexedAPNG(datas, side, side, datas.map(() => Math.round((dur * 1000) / datas.length)), loops);
  let guard = 0;
  while (bytes.length > 950000 && datas.length > 6 && guard < 3) {
    datas = datas.filter((_, i) => i % 2 === 0);
    bytes = await buildIndexedAPNG(datas, side, side, datas.map(() => Math.round((dur * 1000) / datas.length)), loops);
    guard++;
  }
  return bytes;
}

function downscale(src, W, H) {
  const out = cv2d(W, H);
  const c = out.getContext("2d");
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  c.drawImage(src, 0, 0, W, H);
  return out;
}
function fitCanvas(src, W, H) {
  const out = cv2d(W, H);
  const c = out.getContext("2d");
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  const k = Math.min(W / src.width, H / src.height);
  const w = src.width * k, h = src.height * k;
  c.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
  return out;
}

/* =========================================================
   UI build
========================================================= */
const preview = $("#preview");
const pctx = preview.getContext("2d");

/* presets */
const PRESETS = ["了解!", "おはよう", "感謝", "よろしく", "おつかれ", "お願いします!", "いいね", "OK", "押忍!", "よき", "元気?", "大丈夫", "激アツ", "爆上げ", "ワンチャン", "優勝", "天才", "国宝", "神!", "爆笑", "草w", "最高!", "ありがとう", "うける", "おやすみ"];
PRESETS.slice(0, 12).forEach(p => {
  const b = document.createElement("button");
  b.className = "chip"; b.textContent = p;
  b.onclick = () => { state.text = p; $("#text").value = p; update(); };
  $("#presets").appendChild(b);
});

/* color swatches */
function buildSwatches() {
  const wrap = $("#swatches");
  wrap.innerHTML = "";
  Object.keys(STYLE_PRESETS).forEach(key => {
    const p = STYLE_PRESETS[key];
    const b = document.createElement("button");
    b.className = "sw" + (state.style === key ? " on" : "");
    b.dataset.style = key;
    const p0 = p.lines ? p.lines[0] : p;
    b.style.background = p.lines
      ? "linear-gradient(160deg," + p0.top + " 0 48%, " + p0.outer + " 48% 52%, " + p.lines[1].top + " 52% 66%, " + p.lines[1].bottom + " 100%)"
      : "linear-gradient(160deg," + p.top + " 0%, " + p.bottom + " 65%, " + p.outer + " 100%)";
    b.innerHTML = "<span>" + p.name + "</span>";
    b.onclick = () => {
      state.style = key;
      state.colorOver = { top: "", bottom: "", rim: "", outer: "", effect: "" };
      syncColorInputs();
      $$(".sw").forEach(e => e.classList.toggle("on", e.dataset.style === key));
      update();
    };
    wrap.appendChild(b);
  });
}
function syncColorInputs() {
  const pal = makePalette(state);
  const map = { top: pal.top, bottom: pal.bottom, rim: pal.rim, outer: pal.outer, effect: pal.effect };
  $$("#colors input[type=color]").forEach(inp => {
    const k = inp.dataset.co;
    inp.value = hex(map[k]);
  });
}

/* motions */
MOTION_DEF.forEach(m => {
  const b = document.createElement("button");
  b.className = "motion" + (state.motion === m.key ? " on" : "");
  b.dataset.motion = m.key;
  b.innerHTML = "<b>" + m.emoji + "</b><span>" + m.name + "</span>";
  b.onclick = () => {
    state.motion = m.key;
    $$(".motion").forEach(e => e.classList.toggle("on", e.dataset.motion === m.key));
    if (m.key === "story" && state.dur < 3) {
      state.dur = 4;
      $("#dur").value = "4";
    }
    update();
  };
  $("#motions").appendChild(b);
});

/* effect tiles + sliders */
function buildFx() {
  const tiles = $("#fxtiles");
  tiles.innerHTML = "";
  FX_DEF.forEach(f => {
    const b = document.createElement("button");
    b.className = "fxtile" + (state.effects[f.key].on ? " on" : "");
    b.dataset.fx = f.key;
    b.innerHTML = "<b>" + f.emoji + "</b>" + f.name;
    b.onclick = () => {
      state.effects[f.key].on = !state.effects[f.key].on;
      if (state.effects[f.key].on && state.effects[f.key].s < 20) state.effects[f.key].s = 70;
      syncFx();
      update();
    };
    tiles.appendChild(b);
  });
  const sl = $("#fxsliders");
  sl.innerHTML = "";
  /* 新エフェクトが保存データにない場合の安全弁 */
  FX_DEF.forEach(f => { if (!state.effects[f.key]) state.effects[f.key] = { on: false, s: 60 }; });
  FX_DEF.forEach(f => {
    const row = document.createElement("div");
    row.className = "fxsl" + (state.effects[f.key].on ? " on" : " off");
    row.dataset.fx = f.key;
    row.innerHTML = '<i>' + f.emoji + '</i><span>' + f.name + '</span>' +
      '<input type="range" min="0" max="100" value="' + state.effects[f.key].s + '" data-fxs="' + f.key + '">' +
      '<span class="v">' + state.effects[f.key].s + '</span>';
    const rg = row.querySelector("input");
    rg.oninput = () => {
      state.effects[f.key].s = +rg.value;
      row.querySelector(".v").textContent = rg.value;
      if (+rg.value > 0 && !state.effects[f.key].on) { state.effects[f.key].on = true; syncFx(); }
      update(true);
    };
    sl.appendChild(row);
  });
}
function syncFx() {
  $$(".fxtile").forEach(b => b.classList.toggle("on", state.effects[b.dataset.fx].on));
  $$(".fxsl").forEach(r => {
    const on = state.effects[r.dataset.fx].on;
    r.classList.toggle("on", on);
    r.classList.toggle("off", !on);
    const rg = r.querySelector("input");
    rg.value = state.effects[r.dataset.fx].s;
    r.querySelector(".v").textContent = state.effects[r.dataset.fx].s;
  });
  $$("#fxsets button").forEach(b => b.classList.remove("on"));
}
$$("#fxsets button").forEach(b => {
  b.onclick = () => {
    const set = FX_SETS[b.dataset.set];
    FX_DEF.forEach(f => {
      state.effects[f.key].on = (set[f.key] || 0) > 0;
      state.effects[f.key].s = set[f.key] || 0;
    });
    $$("#fxsets button").forEach(x => x.classList.toggle("on", x === b));
    syncFx(); update();
  };
});

/* sliders */
function bindRange(id, key, fmt, scale) {
  const el = $("#" + id), out = $("#" + id + "V");
  el.value = scale ? Math.round(state[key] * scale) : state[key];
  if (out) out.textContent = fmt(state[key]);
  el.oninput = () => {
    state[key] = scale ? (+el.value / scale) : +el.value;
    if (out) out.textContent = fmt(state[key]);
    update();
  };
}
bindRange("border", "border", v => v.toFixed(1), 100);
bindRange("slant", "slant", v => String(v));
bindRange("angle", "angle", v => String(v));
bindRange("depth", "depth", v => String(v));
bindRange("jump", "jump", v => String(Math.round(v)), 0);

/* selects */
function setFontState(txt, cls) {
  const el = $("#fontState");
  if (!el) return;
  el.textContent = txt || "";
  el.className = "fstate" + (cls ? " " + cls : "");
}
$("#font").value = state.font;
$("#font").onchange = async e => {
  state.font = e.target.value;
  setFontState("読込中…", "");
  const ok = await ensureFont(state.font, (state.text || "あ漢") + "ア!?");
  await ensureMulti(state.text);
  setFontState(ok ? "✓" : "読込失敗", ok ? "ok" : "ng");
  sceneCache.clear();
  update(true);
  if (state.tab === "batch") renderBatchGrid();
};
$("#size").value = state.size;
$("#size").onchange = e => { state.size = e.target.value; update(); };
$("#dur").value = String(state.dur);
$("#dur").onchange = e => { state.dur = +e.target.value; save(); };
$("#fps").value = String(state.fps);
$("#fps").onchange = e => { state.fps = +e.target.value; save(); };
$("#loops").value = String(state.loops);
$("#loops").onchange = e => { state.loops = +e.target.value; save(); };

/* text */
$("#text").value = state.text;
$("#text").oninput = e => {
  state.text = e.target.value;
  update();
  /* アラビア語・ハングルが入ったら極太の同梱フォントを読みにいく */
  ensureMulti(state.text).then(ch => { if (ch) { sceneCache.clear(); } });
};

/* 多言語サンプル */
const PRESETS_I18N = ["مبروك!", "حظ سعيد", "대박!", "가즈아!", "太神了!", "發大財!"];
PRESETS_I18N.forEach(p => {
  const b = document.createElement("button");
  b.className = "chip"; b.textContent = p; b.dir = needsShaping(p) ? lineDir(p) : "auto";
  b.onclick = async () => {
    state.text = p; $("#text").value = p;
    await ensureMulti(p);
    sceneCache.clear(); update(true);
  };
  const wrap = $("#presetsI18n");
  if (wrap) wrap.appendChild(b);
});

/* colors */
$$("#colors input[type=color]").forEach(inp => {
  inp.oninput = () => {
    state.colorOver[inp.dataset.co] = inp.value;
    update(true);
  };
});
$("#resetColors").onclick = () => {
  state.colorOver = { top: "", bottom: "", rim: "", outer: "", effect: "" };
  syncColorInputs(); update();
};

/* bg / guide / view */
$$("#bgseg button").forEach(b => {
  b.onclick = () => {
    state.bg = b.dataset.bg;
    $$("#bgseg button").forEach(x => x.classList.toggle("on", x === b));
    $("#frame").className = "frame " + state.bg;
    updateGuide(); save();
  };
});
$("#guideChk").checked = state.guide;
$("#guideChk").onchange = e => { state.guide = e.target.checked; updateGuide(); save(); };

$$("#viewseg button").forEach(b => {
  b.onclick = () => {
    state.view = b.dataset.view;
    $$("#viewseg button").forEach(x => x.classList.toggle("on", x === b));
    if (state.view === "talk") {
      $("#frame").hidden = true; $("#talk").hidden = false;
      $("#bgseg").style.opacity = ".4"; $("#bgseg").style.pointerEvents = "none";
    } else {
      $("#frame").hidden = false; $("#talk").hidden = true;
      $("#bgseg").style.opacity = "1"; $("#bgseg").style.pointerEvents = "auto";
    }
  };
});
$("#playBtn").onclick = () => {
  state.playing = !state.playing;
  $("#playIcon").textContent = state.playing ? "❚❚" : "▶";
  $("#playLabel").textContent = state.playing ? "停止" : "再生";
};

/* tabs */
$$(".tabs button").forEach(b => {
  b.onclick = () => {
    state.tab = b.dataset.tab;
    $$(".tabs button").forEach(x => x.classList.toggle("on", x === b));
    $("#pane-single").hidden = state.tab !== "single";
    $("#pane-batch").hidden = state.tab !== "batch";
    if (state.tab === "batch") renderBatchGrid();
  };
});

/* seed */
$("#seedLabel").textContent = "SEED " + state.seed;
$("#reseed").onclick = () => {
  state.seed = Math.floor(Math.random() * 9000) + 1000;
  $("#seedLabel").textContent = "SEED " + state.seed;
  update(true);
};

/* exports */
$("#dlPng").onclick = async () => {
  await ensureFont(state.font, (state.text || "激アツ") + "あ漢ア!?");
  await ensureMulti(state.text);
  const o0 = Object.assign({}, state, { motion: state.motion });
  const c = renderFrame(state.text || "激アツ", o0, restOf(o0), 20, null, 2);
  const out = downscale(c, SIZES[state.size].w, SIZES[state.size].h);
  out.toBlob(b => { download(b, "pachinko_" + safeName(state.text) + "_" + out.width + "x" + out.height + ".png"); toast("PNGを保存しました"); }, "image/png");
};
$("#dlApng").onclick = async () => {
  await ensureFont(state.font, (state.text || "激アツ") + "あ漢ア!?");
  await ensureMulti(state.text);
  const btn = $("#dlApng");
  btn.disabled = true; const old = btn.textContent; btn.textContent = "生成中…";
  try {
    const r = await makeAPNGFor(state, state.text || "激アツ");
    download(new Blob([r.bytes], { type: "image/apng" }), "pachinko_" + safeName(state.text) + "_anim.png");
    toast("APNGを保存しました（" + r.frames + "フレーム / " + Math.round(r.size / 1024) + "KB）");
  } catch (e) { console.error(e); toast("APNG生成に失敗しました"); }
  btn.disabled = false; btn.textContent = old;
};

$("#recWebm").onclick = async () => {
  const btn = $("#recWebm");
  if (btn.disabled) return;
  btn.disabled = true; const old = btn.textContent; btn.textContent = "録画中…";
  try {
    const sz = SIZES.anim;
    const cv = cv2d(sz.w, sz.h);
    const c = cv.getContext("2d");
    const stream = cv.captureStream(30);
    let mime = "video/webm;codecs=vp9";
    if (!MediaRecorder.isTypeSupported(mime)) mime = "video/webm;codecs=vp8";
    if (!MediaRecorder.isTypeSupported(mime)) mime = "video/webm";
    if (window.MediaRecorder && MediaRecorder.isTypeSupported("video/mp4;codecs=avc1")) mime = "video/mp4;codecs=avc1";
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = res; });
    rec.start();
    const dur = durOf(state) * 1000;
    const animO = Object.assign({}, state, { size: "anim" });
    const t0 = performance.now();
    await new Promise(res => {
      function tick() {
        const el = performance.now() - t0;
        const t = (el / dur) % 1;
        const f = renderFrame(state.text || "激アツ", animO, t, Math.floor(el / 80), cv.canvas ? cv : null, 1);
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, sz.w, sz.h);
        c.drawImage(f, 0, 0, sz.w, sz.h);
        if (el < dur) requestAnimationFrame(tick); else res();
      }
      requestAnimationFrame(tick);
    });
    rec.stop();
    await done;
    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    download(blob, "pachinko_" + safeName(state.text) + "." + (mime.indexOf("mp4") >= 0 ? "mp4" : "webm"));
    toast("動画を保存しました");
  } catch (e) { console.error(e); toast("録画に失敗しました"); }
  btn.disabled = false; btn.textContent = old;
};

function safeName(t) {
  return String(t || "stamp").replace(/[\s\n\/\\:*?"<>|]+/g, "_").slice(0, 18) || "stamp";
}

/* =========================================================
   preview loop
========================================================= */
let previewSS = 2;
let scratch = null;
let tsvCache = { txt: null, rows: null };
function tsvRows() {
  if (tsvCache.txt !== state.tsv) {
    tsvCache.txt = state.tsv;
    tsvCache.rows = parseTSV(state.tsv);
  }
  return tsvCache.rows;
}
function update(resetCache) {
  save();
}
function updateGuide() {
  const g = $("#guide");
  const sz = SIZES[state.size];
  if (!state.guide || state.view !== "stamp") { g.style.display = "none"; return; }
  g.style.display = "block";
  g.style.left = (10 / sz.w * 100) + "%";
  g.style.right = (10 / sz.w * 100) + "%";
  g.style.top = (10 / sz.h * 100) + "%";
  g.style.bottom = (10 / sz.h * 100) + "%";
}

const talkCanvas = $("#talkCanvas");
const tctx = talkCanvas.getContext("2d");

function activeSpec() {
  if (state.tab === "batch") {
    const rows = tsvRows();
    if (rows.length) {
      const idx = clamp(state.activeIdx, 0, rows.length - 1);
      return { o: resolveRow(rows[idx], idx, state), text: rows[idx].text, row: rows[idx], idx };
    }
  }
  return { o: state, text: state.text || "激アツ", row: null, idx: 0 };
}

let lastFrameTime = 0;
let lastDraw = 0;
let animStart = performance.now();
function loop(now) {
  lastFrameTime = now;

  const sz = SIZES[state.size];
  const wantSS = sz.w <= 400 ? 2 : 1;
  if (previewSS !== wantSS) previewSS = wantSS;
  if (preview.width !== sz.w * previewSS) {
    preview.width = sz.w * previewSS;
    preview.height = sz.h * previewSS;
    updateGuide();
  }

  if (now - lastDraw < 24) { requestAnimationFrame(loop); return; }
  lastDraw = now;

  const spec = activeSpec();
  const durMs = durOf(state) * 1000;
  const t = state.playing ? ((now - animStart) % durMs) / durMs : restOf(spec.o);
  const fr = Math.floor((now - animStart) / (1000 / 12));

  if (state.view === "stamp") {
    const W = sz.w * previewSS, H = sz.h * previewSS;
    if (!scratch || scratch.width !== W || scratch.height !== H) scratch = cv2d(W, H);
    renderFrame(spec.text, spec.o, t, fr, scratch, previewSS);
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, preview.width, preview.height);
    pctx.drawImage(scratch, 0, 0);
  } else {
    const c = renderFrame(spec.text, spec.o, t, fr, null, 1);
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, talkCanvas.width, talkCanvas.height);
    tctx.drawImage(c, 0, 0, talkCanvas.width, talkCanvas.height);
  }
  requestAnimationFrame(loop);
}

/* =========================================================
   batch
========================================================= */
let batchRows = [];
let batchSpecs = [];
let cellCanvases = [];
let animCell = null;

async function ensureRowFonts() {
  const rows = parseTSV(state.tsv);
  const fonts = Array.from(new Set(rows.map(r => r.font).filter(Boolean)));
  const text = rows.map(r => r.text).join("");
  for (let i = 0; i < fonts.length; i++) await ensureFont(fonts[i], text || "あ漢");
  await ensureMulti(text);
  return rows;
}

function renderBatchGrid() {
  batchRows = parseTSV(state.tsv);
  $("#batchCount").textContent = batchRows.length + "件";
  const grid = $("#batchGrid");
  grid.innerHTML = "";
  cellCanvases = [];
  batchSpecs = [];
  const W = 185, H = 160;

  batchRows.forEach((row, i) => {
    const o = resolveRow(row, i, state);
    batchSpecs.push(o);
    const cell = document.createElement("div");
    cell.className = "cell" + (i === state.activeIdx ? " sel" : "");
    cell.dataset.idx = i;
    const cv = cv2d(W, H);
    const ctx = cv.getContext("2d");
    const of = Object.assign({}, o, { size: "anim" });
    const f = renderFrame(row.text, of, restOf(of), 20, null, 1);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(f, 0, 0, W, H);
    cellCanvases.push({ cv, ctx, row, o, W, H });
    const num = document.createElement("span");
    num.className = "num"; num.textContent = String(i + 1).padStart(2, "0");
    const mo = document.createElement("span");
    mo.className = "mo";
    const md = MOTION_DEF.find(m => m.key === o.motion);
    mo.textContent = md ? md.emoji : "";
    cell.appendChild(cv); cell.appendChild(num); cell.appendChild(mo);
    cell.onclick = (ev) => {
      ev.preventDefault();
      selectCell(i);
    };
    cell.onmouseenter = () => { if (window.matchMedia("(hover:hover)").matches) selectCell(i, true); };
    grid.appendChild(cell);
  });
  syncMainIdx();
}

function selectCell(i, hoverOnly) {
  state.activeIdx = i;
  $$(".cell").forEach((c, k) => c.classList.toggle("sel", k === i));
  if (!hoverOnly) {
    // switch to talk preview and play
    state.view = "talk";
    $$("#viewseg button").forEach(x => x.classList.toggle("on", x.dataset.view === "talk"));
    $("#frame").hidden = true; $("#talk").hidden = false;
    $("#bgseg").style.opacity = ".4"; $("#bgseg").style.pointerEvents = "none";
    animStart = performance.now();
    state.playing = true;
    $("#playIcon").textContent = "❚❚"; $("#playLabel").textContent = "停止";
  }
  // animate that cell once in place
  playCellOnce(i);
}
let cellAnim = 0;
function playCellOnce(i) {
  const data = cellCanvases[i];
  if (!data) return;
  cancelAnimationFrame(cellAnim);
  const { cv, ctx, row, o, W, H } = data;
  const dur = durOf(Object.assign({}, o, { dur: state.bDur })) * 1000;
  const start = performance.now();
  function tick() {
    const el = performance.now() - start;
    if (el > dur) {
      const of2 = Object.assign({}, o, { size: "anim" });
      const f = renderFrame(row.text, of2, restOf(of2), 20, null, 1);
      ctx.clearRect(0, 0, W, H); ctx.drawImage(f, 0, 0, W, H);
      return;
    }
    const t = el / dur;
    const f = renderFrame(row.text, Object.assign({}, o, { size: "anim" }), t, Math.floor(el / 80), null, 1);
    ctx.clearRect(0, 0, W, H); ctx.drawImage(f, 0, 0, W, H);
    cellAnim = requestAnimationFrame(tick);
  }
  cellAnim = requestAnimationFrame(tick);
}

function syncMainIdx() {
  const sel = $("#mainIdx");
  const n = Math.max(1, batchRows.length);
  if (sel.options.length !== n) {
    sel.innerHTML = "";
    for (let i = 1; i <= n; i++) {
      const o = document.createElement("option");
      o.value = i; o.textContent = String(i).padStart(2, "0");
      sel.appendChild(o);
    }
  }
  sel.value = String(clamp(state.mainIdx, 1, n));
  state.mainIdx = +sel.value;
}
$("#mainIdx").onchange = e => { state.mainIdx = +e.target.value; save(); };

/* TSV input */
$("#tsvText").value = state.tsv;
$("#tsvText").oninput = e => {
  state.tsv = e.target.value;
  $("#batchCount").textContent = parseTSV(state.tsv).length + "件";
  clearTimeout(window.__bT);
  window.__bT = setTimeout(renderBatchGrid, 400);
};
$("#tsvLoad").onclick = () => $("#tsvFile").click();
$("#tsvFile").onchange = e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    state.tsv = String(r.result);
    $("#tsvText").value = state.tsv;
    renderBatchGrid();
    toast("TSVを読み込みました（" + batchRows.length + "件）");
  };
  r.readAsText(f, "UTF-8");
  e.target.value = "";
};
$("#fillSample").onclick = () => {
  state.tsv = SAMPLE_TSV;
  $("#tsvText").value = state.tsv;
  renderBatchGrid();
};
$("#clearTsv").onclick = () => {
  state.tsv = ""; $("#tsvText").value = ""; renderBatchGrid();
};
$("#sampleDl").onclick = () => {
  download(new Blob(["\ufeff" + SAMPLE_TSV], { type: "text/tab-separated-values" }), "pachinko_sample_40.tsv");
};
$("#autoRotate").checked = state.autoRotate;
$("#autoRotate").onchange = e => { state.autoRotate = e.target.checked; renderBatchGrid(); };
$("#withLine").checked = state.withLine;
$("#withLine").onchange = e => { state.withLine = e.target.checked; $("#mainRow").style.display = e.target.checked ? "flex" : "none"; save(); };
$("#mainRow").style.display = state.withLine ? "flex" : "none";
$("#bDur").value = String(state.bDur);
$("#bFps").value = String(state.bFps);
$("#bLoops").value = String(state.bLoops);
$("#bDur").onchange = e => { state.bDur = +e.target.value; };
$("#bFps").onchange = e => { state.bFps = +e.target.value; };
$("#bLoops").onchange = e => { state.bLoops = +e.target.value; };

/* progress */
function setProgress(cur, total, label) {
  $("#progressWrap").hidden = false;
  $("#progressBar").style.width = (total ? (cur / total * 100) : 0) + "%";
  $("#progressText").textContent = label || (cur + " / " + total + " 生成中…");
}
function hideProgress() { setTimeout(() => { $("#progressWrap").hidden = true; }, 1200); }

/* ZIP: static PNG */
$("#zipPng").onclick = async () => {
  const rows = parseTSV(state.tsv);
  if (!rows.length) { toast("TSVが空です"); return; }
  await ensureRowFonts();
  const btn = $("#zipPng");
  btn.disabled = true;
  try {
    const files = [];
    for (let i = 0; i < rows.length; i++) {
      setProgress(i, rows.length, (i + 1) + " / " + rows.length + " 書き出し中…");
      const o = resolveRow(rows[i], i, state);
      const of3 = Object.assign({}, o, { size: "stamp" });
      const f = renderFrame(rows[i].text, of3, restOf(of3), 20, null, 2);
      const out = downscale(f, 370, 320);
      const data = await pngBytes(out);
      files.push({ name: fileName(rows[i].name, i), data });
      if (i % 4 === 3) await yieldUI();
    }
    if (state.withLine) {
      const idx = clamp(state.mainIdx - 1, 0, rows.length - 1);
      const o = resolveRow(rows[idx], idx, state);
      const of4 = Object.assign({}, o, { size: "stamp" });
      const f = renderFrame(rows[idx].text, of4, restOf(of4), 20, null, 2);
      const out = downscale(f, 370, 320);
      const mainC = fitCanvas(out, 240, 240);
      files.push({ name: "main.png", data: await pngBytes(mainC) });
      files.push({ name: "tab.png", data: await pngBytes(fitCanvas(out, 96, 74)) });
    }
    const zip = makeZip(files);
    download(zip, "pachinko_stamps_" + rows.length + "枚.zip");
    setProgress(rows.length, rows.length, "完了！");
    toast(rows.length + "枚のZIPを作成しました");
  } catch (e) { console.error(e); toast("ZIP作成に失敗しました"); }
  btn.disabled = false; hideProgress();
};

/* ZIP: animated APNG */
$("#zipApng").onclick = async () => {
  const rows = parseTSV(state.tsv).slice(0, 24);
  if (!rows.length) { toast("TSVが空です"); return; }
  await ensureRowFonts();
  const btn = $("#zipApng");
  btn.disabled = true;
  try {
    const files = [];
    let totalBytes = 0;
    const t0 = performance.now();
    for (let i = 0; i < rows.length; i++) {
      setProgress(i, rows.length, (i + 1) + " / " + rows.length + " APNG生成中…");
      await yieldUI();
      const o = resolveRow(rows[i], i, state);
      const animO = Object.assign({}, o, { size: "anim", dur: state.bDur, fps: state.bFps, loops: state.bLoops });
      const r = await makeAPNGFor(animO, rows[i].text);
      files.push({ name: fileName(rows[i].name, i), data: r.bytes });
      totalBytes += r.bytes.length;
      setProgress(i + 1, rows.length, (i + 1) + " / " + rows.length + " 完了（" + Math.round(totalBytes / 1024) + "KB）");
      await yieldUI();
    }
    if (state.withLine) {
      setProgress(rows.length, rows.length, "main.png を生成中…");
      const idx = clamp(state.mainIdx - 1, 0, rows.length - 1);
      const o = resolveRow(rows[idx], idx, state);
      const animO = Object.assign({}, o, { size: "anim", dur: state.bDur, fps: state.bFps, loops: state.bLoops });
      const r = await makeAPNGFor(animO, rows[idx].text);
      files.push({ name: "main.png", data: await makeSquareAPNG(animO, rows[idx].text, 240) });
      const of5 = Object.assign({}, o, { size: "stamp" });
      const f = renderFrame(rows[idx].text, of5, restOf(of5), 20, null, 2);
      files.push({ name: "tab.png", data: await pngBytes(fitCanvas(downscale(f, 370, 320), 96, 74)) });
    }
    const zip = makeZip(files);
    download(zip, "pachinko_anim_" + rows.length + "枚.zip");
    const sec = ((performance.now() - t0) / 1000).toFixed(1);
    setProgress(rows.length, rows.length, "完了！ " + rows.length + "枚 / 合計 " + Math.round(totalBytes / 1024) + "KB / " + sec + "秒");
    toast("アニメスタンプ " + rows.length + "種を作成しました");
  } catch (e) { console.error(e); toast("生成に失敗しました"); }
  btn.disabled = false; hideProgress();
};

function fileName(name, i) {
  let n = (name || "").trim();
  if (!n) return String(i + 1).padStart(2, "0") + ".png";
  if (!/\.png$/i.test(n)) n += ".png";
  return n.replace(/[\/\\:*?"<>|]/g, "_");
}

/* =========================================================
   sample TSV (40)
========================================================= */
const SAMPLE_ROWS = [
  ["了解!", "gold", "cutin", "稲妻+集中線"],
  ["おはよう", "rainbow", "sparkle", "キラキラ"],
  ["感謝", "gold", "static", ""],
  ["よろしく", "gold", "cutin", ""],
  ["おつかれ", "red", "fire", "炎+後光"],
  ["お願い\\nします!", "gold", "zoom", "集中線+衝撃波"],
  ["いいね", "rainbow", "sparkle", ""],
  ["OK", "blue", "zoom", ""],
  ["押忍!", "gold", "shake", "稲妻+炎"],
  ["よき", "purple", "sparkle", ""],
  ["元気?", "gold", "cutin", ""],
  ["飲もう", "red", "fire", ""],
  ["作る", "gold", "static", "なし"],
  ["大丈夫", "gold", "zoom", ""],
  ["詳しく", "blue", "static", ""],
  ["激アツ", "gold", "cutin", "全部"],
  ["爆上げ", "red", "fire", "炎+後光+衝撃波"],
  ["ワンチャン", "rainbow", "spin3d", ""],
  ["優勝", "gold", "spin3d", "稲妻+集中線"],
  ["天才", "purple", "spin3d", ""],
  ["国宝", "gold", "zoom", ""],
  ["神!", "gold", "cutin", "稲妻+キラキラ"],
  ["爆笑", "red", "shake", ""],
  ["ワロタ", "rainbow", "shake", ""],
  ["草w", "purple", "static", ""],
  ["最高!", "gold", "cutin", ""],
  ["ありがとう", "rainbow", "sparkle", ""],
  ["うける", "red", "zoom", ""],
  ["おやすみ", "blue", "sparkle", ""],
  ["がんばれ", "gold", "zoom", "集中線"],
  ["すごい!", "purple", "cutin", ""],
  ["まじか", "red", "shake", "稲妻"],
  ["了解です", "gold", "static", ""],
  ["おめでとう", "rainbow", "spin3d", "キラキラ+後光"],
  ["ありがと!", "gold", "sparkle", ""],
  ["だいじょうぶ", "green", "static", ""],
  ["はやく!", "red", "zoom", ""],
  ["まって!", "blue", "cutin", ""],
  ["えらい!", "gold", "sparkle", "キラキラ"],
  ["おつかれさま", "rainbow", "fire", "炎+集中線"]
];
const SAMPLE_FONTS = ["reggae", "reggae", "mochi", "dela", "reggae", "dela", "mochi", "rock", "reggae", "kaisei"];
const SAMPLE_TSV = "文字\t色\t動き\tエフェクト\tファイル名\tフォント\n" +
  SAMPLE_ROWS.map((r, i) => r[0] + "\t" + r[1] + "\t" + r[2] + "\t" + r[3] + "\t" + String(i + 1).padStart(2, "0") + ".png" + "\t" + SAMPLE_FONTS[i % SAMPLE_FONTS.length]).join("\n");

/* =========================================================
   boot
========================================================= */
async function boot() {
  buildSwatches();
  buildFx();
  syncColorInputs();
  syncFx();
  $("#frame").className = "frame " + state.bg;
  $$("#bgseg button").forEach(x => x.classList.toggle("on", x.dataset.bg === state.bg));
  $$("#viewseg button").forEach(x => x.classList.toggle("on", x.dataset.view === state.view));
  $("#pane-single").hidden = state.tab !== "single";
  $("#pane-batch").hidden = state.tab !== "batch";
  $$(".tabs button").forEach(x => x.classList.toggle("on", x.dataset.tab === state.tab));
  if (state.tsv) { $("#tsvText").value = state.tsv; }
  $("#seedLabel").textContent = "SEED " + state.seed;
  updateGuide();
  // 選択中のフォントを確実に読み終えてから描き始める
  setFontState("読込中…", "");
  const ok = await ensureFont(state.font, (state.text || "激アツ") + "あ漢ア!?");
  await ensureMulti(state.text);
  setFontState(ok ? "✓" : "読込失敗", ok ? "ok" : "ng");
  sceneCache.clear();
  requestAnimationFrame(loop);
  if (state.tab === "batch") setTimeout(() => { ensureRowFonts().then(renderBatchGrid); }, 60);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { sceneCache.clear(); });
    try { document.fonts.addEventListener("loadingdone", () => { sceneCache.clear(); }); } catch (e) {}
  }
}
boot();

/* =========================================================
   test hooks
========================================================= */
window.PT = {
  state,
  FONTS,
  ensureFont,
  ensureMulti,
  needsShaping,
  lineDir,
  loaded: () => Object.assign({}, FONT_LOADED),
  clearCache: () => sceneCache.clear(),
  SIZES,
  parseTSV,
  resolveRow,
  debugLayout: (text, over) => {
    const o = Object.assign({}, state, { motion: "static" }, over || {}, { size: (over && over.size) || "stamp" });
    const sz = SIZES[o.size];
    const L = buildLayout(text, sz.w, sz.h, o);
    if (!L) return null;
    return { k: L.k, size: L.size, ascR: L.ascR, descR: L.descR, halfW: L.halfW, halfH: L.halfH,
      baseline: L.lines[0].baseline, w: sz.w, h: sz.h };
  },
  renderStatic: (text, over) => {
    const o = Object.assign({}, state, { motion: "static" }, over || {}, { size: (over && over.size) || "stamp" });
    const sc = SIZES[o.size];
    const c = renderFrame(text, o, restOf(o), 20, null, 2);
    return downscale(c, sc.w, sc.h);
  },
  renderAt: (text, over, t, fr) => {
    const o = Object.assign({}, state, over || {}, { size: (over && over.size) || "anim" });
    const sc = SIZES[o.size];
    const c = renderFrame(text, o, t, fr || 0, null, 2);
    return downscale(c, sc.w, sc.h);
  },
  makeAPNGFor: async (text, over) => {
    const o = Object.assign({}, state, over || {});
    return makeAPNGFor(o, text);
  },
  buildBatch: async (tsv, count) => {
    const rows = parseTSV(tsv).slice(0, count || 40);
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const o = resolveRow(rows[i], i, state);
      const of = Object.assign({}, o, { size: "stamp" });
      const f = renderFrame(rows[i].text, of, restOf(of), 20, null, 2);
      const c = downscale(f, 370, 320);
      out.push({ text: rows[i].text, style: o.style, motion: o.motion, url: c.toDataURL("image/png") });
      await yieldUI();
    }
    return out;
  },
  SAMPLE_TSV
};
})();
