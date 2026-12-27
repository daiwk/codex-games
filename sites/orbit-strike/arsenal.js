// Indices are shared by the models, ship selector and local time records.
export const ships = [
  { id:'XF-07', name:'游隼', role:'均衡型战机', hull:100, shield:70, speed:57, strafe:34, reload:4.6,
    weapon:'pulse', missile:'twin', special:'beam', color:0x54e5ff },
  { id:'VX-12', name:'夜枭', role:'高速截击机', hull:85, shield:55, speed:64, strafe:43, reload:4.1,
    weapon:'rapid', missile:'viper', special:'swarm', color:0x9e8aff },
  { id:'AX-29', name:'赤鲨', role:'重装攻击机', hull:135, shield:95, speed:51, strafe:28, reload:5.0,
    weapon:'scatter', missile:'torpedo', special:'inferno', color:0xff7733 },
  { id:'LR-34', name:'长矛', role:'远程狙击机', hull:90, shield:65, speed:55, strafe:32, reload:4.8,
    weapon:'rail', missile:'sabre', special:'orbital', color:0xffba40 },
  { id:'EN-48', name:'飞鳐', role:'电子战机', hull:90, shield:90, speed:59, strafe:38, reload:4.5,
    weapon:'arc', missile:'volt', special:'emp', color:0x36ffda },
  { id:'NS-55', name:'幽影', role:'等离子战机', hull:95, shield:75, speed:61, strafe:39, reload:4.2,
    weapon:'plasma', missile:'warp', special:'vortex', color:0xd575ff },
  { id:'HB-61', name:'山岳', role:'重型轰炸机', hull:155, shield:105, speed:48, strafe:26, reload:5.4,
    weapon:'scatter', missile:'cluster', special:'barrage', color:0x85ff69 },
  { id:'OR-76', name:'日冕', role:'护卫战机', hull:110, shield:100, speed:54, strafe:31, reload:4.7,
    weapon:'arc', missile:'helix', special:'storm', color:0xffe79a },
  { id:'RX-90', name:'血刃', role:'突击战机', hull:115, shield:55, speed:62, strafe:41, reload:4.4,
    weapon:'rapid', missile:'razor', special:'cross', color:0xff3a58 },
];

export const weapons = {
  pulse:'双联脉冲', rapid:'速射机炮', scatter:'霰弹炮',
  rail:'电磁轨炮', arc:'链式电弧', plasma:'等离子炮',
};
export const missiles = {
  twin:'双隼追弹', viper:'逐影蛇弹', torpedo:'烈齿重雷',
  sabre:'破甲长钉', volt:'磁暴飞弹', warp:'折跃飞弹',
  cluster:'子母重弹', helix:'日冕旋弹', razor:'回旋刃弹',
};
export const specials = {
  beam:'聚能光束', swarm:'夜袭蜂群', inferno:'熔核风暴',
  orbital:'天基裁决', emp:'脉冲封锁', vortex:'引力奇点',
  barrage:'饱和轰炸', storm:'雷霆风暴', cross:'血色双斩',
};
