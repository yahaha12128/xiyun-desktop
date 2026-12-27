export interface Poem {
  text: string;
  author: string;
  title: string;
}

/** 日历空态展示的古典诗词短句（按日期稳定选取，可点「换一句」轮换） */
export const POEMS: Poem[] = [
  { text: '明月松间照，清泉石上流。', author: '王维', title: '山居秋暝' },
  { text: '行到水穷处，坐看云起时。', author: '王维', title: '终南别业' },
  { text: '空山不见人，但闻人语响。', author: '王维', title: '鹿柴' },
  { text: '大漠孤烟直，长河落日圆。', author: '王维', title: '使至塞上' },
  { text: '采菊东篱下，悠然见南山。', author: '陶渊明', title: '饮酒·其五' },
  { text: '海内存知己，天涯若比邻。', author: '王勃', title: '送杜少府之任蜀州' },
  { text: '落霞与孤鹜齐飞，秋水共长天一色。', author: '王勃', title: '滕王阁序' },
  { text: '长风破浪会有时，直挂云帆济沧海。', author: '李白', title: '行路难·其一' },
  { text: '天生我材必有用，千金散尽还复来。', author: '李白', title: '将进酒' },
  { text: '仰天大笑出门去，我辈岂是蓬蒿人。', author: '李白', title: '南陵别儿童入京' },
  { text: '会当凌绝顶，一览众山小。', author: '杜甫', title: '望岳' },
  { text: '随风潜入夜，润物细无声。', author: '杜甫', title: '春夜喜雨' },
  { text: '读书破万卷，下笔如有神。', author: '杜甫', title: '奉赠韦左丞丈二十二韵' },
  { text: '春眠不觉晓，处处闻啼鸟。', author: '孟浩然', title: '春晓' },
  { text: '欲穷千里目，更上一层楼。', author: '王之涣', title: '登鹳雀楼' },
  { text: '山重水复疑无路，柳暗花明又一村。', author: '陆游', title: '游山西村' },
  { text: '纸上得来终觉浅，绝知此事要躬行。', author: '陆游', title: '冬夜读书示子聿' },
  { text: '问渠那得清如许？为有源头活水来。', author: '朱熹', title: '观书有感·其一' },
  { text: '等闲识得东风面，万紫千红总是春。', author: '朱熹', title: '春日' },
  { text: '不畏浮云遮望眼，自缘身在最高层。', author: '王安石', title: '登飞来峰' },
  { text: '春风又绿江南岸，明月何时照我还。', author: '王安石', title: '泊船瓜洲' },
  { text: '竹外桃花三两枝，春江水暖鸭先知。', author: '苏轼', title: '惠崇春江晚景' },
  { text: '竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。', author: '苏轼', title: '定风波' },
  { text: '但愿人长久，千里共婵娟。', author: '苏轼', title: '水调歌头' },
  { text: '人间有味是清欢。', author: '苏轼', title: '浣溪沙' },
  { text: '小荷才露尖尖角，早有蜻蜓立上头。', author: '杨万里', title: '小池' },
  { text: '接天莲叶无穷碧，映日荷花别样红。', author: '杨万里', title: '晓出净慈寺送林子方' },
  { text: '沾衣欲湿杏花雨，吹面不寒杨柳风。', author: '志南', title: '绝句' },
  { text: '春色满园关不住，一枝红杏出墙来。', author: '叶绍翁', title: '游园不值' },
  { text: '落红不是无情物，化作春泥更护花。', author: '龚自珍', title: '己亥杂诗' },
  { text: '千磨万击还坚劲，任尔东西南北风。', author: '郑燮', title: '竹石' },
  { text: '不要人夸好颜色，只留清气满乾坤。', author: '王冕', title: '墨梅' },
  { text: '粉骨碎身浑不怕，要留清白在人间。', author: '于谦', title: '石灰吟' },
  { text: '沉舟侧畔千帆过，病树前头万木春。', author: '刘禹锡', title: '酬乐天扬州初逢席上见赠' },
  { text: '晴空一鹤排云上，便引诗情到碧霄。', author: '刘禹锡', title: '秋词' },
  { text: '春江潮水连海平，海上明月共潮生。', author: '张若虚', title: '春江花月夜' },
  { text: '海上生明月，天涯共此时。', author: '张九龄', title: '望月怀远' },
  { text: '莫愁前路无知己，天下谁人不识君。', author: '高适', title: '别董大' },
  { text: '洛阳亲友如相问，一片冰心在玉壶。', author: '王昌龄', title: '芙蓉楼送辛渐' },
  { text: '停车坐爱枫林晚，霜叶红于二月花。', author: '杜牧', title: '山行' },
  { text: '天街小雨润如酥，草色遥看近却无。', author: '韩愈', title: '早春呈水部张十八员外' },
  { text: '几处早莺争暖树，谁家新燕啄春泥。', author: '白居易', title: '钱塘湖春行' },
  { text: '日出江花红胜火，春来江水绿如蓝。', author: '白居易', title: '忆江南' },
  { text: '野火烧不尽，春风吹又生。', author: '白居易', title: '赋得古原草送别' },
  { text: '山光悦鸟性，潭影空人心。', author: '常建', title: '题破山寺后禅院' },
  { text: '独在异乡为异客，每逢佳节倍思亲。', author: '王维', title: '九月九日忆山东兄弟' },
  { text: '年年岁岁花相似，岁岁年年人不同。', author: '刘希夷', title: '代悲白头翁' },
];

/** 按日期键算一个稳定的起始序号，让同一天打开总能看到同一句 */
export function poemIndexFor(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash % POEMS.length;
}

/** 取某天的诗词：offset 为「换一句」的偏移量，可为任意整数 */
export function poemFor(key: string, offset = 0): Poem {
  const total = POEMS.length;
  const index = (((poemIndexFor(key) + offset) % total) + total) % total;
  return POEMS[index];
}
