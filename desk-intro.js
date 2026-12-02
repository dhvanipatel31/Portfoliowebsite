// Homepage landing, part 1: the desk (see desk-intro.css).
//
// A full-screen overlay above the page. The camera move is a real dolly
// from the reference video, extracted into 130 stills
// (assets/desk-intro/lg|sm/000-129.webp). One scroll, tap, click or key
// plays the whole entry, about 2.3s:
//   1. zoom: the frames play forward, then the canvas keeps zooming past the
//      last frame until the iMac screen fills the window. Zoom speed is
//      constant in log space across that hand-off, so it reads as one move.
//   2. the sharp lock screen (.desk-shutter) fades in over the zoomed frame;
//   3. the lock screen lifts away like a shutter, revealing the hero.
// Scrolling is locked throughout. It plays once per tab (sessionStorage);
// "back to desk" plays it in reverse, and the next entry skips the build.
//
// Events on window: 'deskintro:revealed' (detail.replay = true after a
// back-to-desk round trip), 'deskintro:skip', 'deskintro:closing'.
// QA: window.deskIntro.enter() / .exit() / .skip(); add ?debug to the URL
// for window.__deskIntro(z), which paints the camera at progress z (0-1).
(function(){
  const root = document.getElementById('deskIntro');
  if(!root) return;
  const html     = document.documentElement;
  const stage    = root.querySelector('.desk-intro__stage');
  const canvas   = root.querySelector('.desk-intro__canvas');
  const objects  = root.querySelector('.desk-intro__objects');
  const skipBtn  = root.querySelector('.desk-intro__skip');
  const shutter  = root.querySelector('.desk-shutter');
  const timeEl   = root.querySelector('.desk-shutter__time');
  const dateEl   = root.querySelector('.desk-shutter__date');
  const screenEl = root.querySelector('.desk-intro__screen');
  const backBtn  = document.querySelector('.back-to-desk');
  const ctx = canvas.getContext('2d', { alpha: false });
  if(!ctx) return;

  // ---------- easy tweaks ----------
  const TIMING = {
    zoomIn: 1450,      // ms: desk to full-screen lock screen
    fadeAt: 0.84,      // share of the zoom after which the sharp lock screen fades in
    hold: 90,          // ms: beat on the full-screen lock screen before it lifts
    lift: 760,         // ms: the shutter rolls up and away
    drop: 620,         // ms: back to desk, the shutter rolls down
    unfade: 220,       // ms: back to desk, lock screen dissolves into the frame
    zoomOut: 1400,     // ms: back to desk, camera pulls out
    skipFade: 380      // ms: Skip intro fade
  };
  const STORE_KEY = 'dp:intro-done';

  const COUNT = 130, LAST = COUNT - 1, IMG_W = 1920, IMG_H = 1080;
  // The iMac screen in the last frame (px). OVERSCAN must match
  // .desk-shutter__screen in desk-intro.css so the two line up.
  const SCREEN = { x: 365, y: 106, w: 1239, h: 642 };
  const OVERSCAN = 1.03;
  // The iMac screen in each frame, as 4 corners [tl, tr, br, bl] in frame px
  // (tracked from the inner bezel edges in two passes, lightly smoothed;
  // frame 0 checked by hand against the bezel). The sharp lock screen
  // is pinned onto this quad with a perspective transform.
  const SCREEN_QUADS = [
    [834.1,365.3,960.9,335.5,973.7,438.8,846.4,476.5],
    [832.9,364.7,963,335,975.9,439.4,845.2,476.9],
    [831.7,364.3,965.2,334.4,978,440,843.9,477.5],
    [830,363.8,968.2,333.8,980.9,440.7,842.4,478.4],
    [828.5,363.4,971.4,333.2,983.8,441.5,840.8,479.4],
    [826.9,362.9,974.4,332.6,986.9,442.1,839.4,480.4],
    [825.7,362.6,976.6,332.1,989.3,442.6,838.4,481.1],
    [824.2,362.1,979.6,331.5,992.5,443.4,836.9,482],
    [822.7,361.6,982.8,330.9,995.7,444.3,835.4,483],
    [821.2,361.1,986,330.3,998.9,445.2,833.9,483.9],
    [819.9,360.7,988.5,329.9,1001.3,445.9,832.9,484.6],
    [818.2,360.1,992,329.4,1004.8,447,831.4,485.6],
    [816.6,359.5,995.5,328.8,1008.3,448.1,829.8,486.7],
    [815.1,359,999.2,328.2,1011.9,449.2,828.3,487.8],
    [813.9,358.6,1001.8,327.8,1014.5,450,827,488.6],
    [812.3,357.9,1005.6,327.2,1018.1,451.1,825.4,489.7],
    [810.6,357.3,1009.4,326.7,1021.6,452.3,823.7,490.8],
    [809.1,356.7,1013.3,326.2,1025.4,453.6,821.9,492],
    [807.8,356.2,1016.2,325.8,1028.3,454.5,820.7,492.8],
    [806.2,355.5,1020.2,325.2,1032.1,455.7,819,494],
    [804.4,354.7,1024.1,324.7,1035.9,456.9,817.4,495.1],
    [802.7,354,1028.1,324.1,1039.7,458.4,815.7,496.1],
    [801.4,353.3,1031.2,323.8,1042.7,459.5,814.3,497.1],
    [800.5,352.8,1033.2,323.6,1044.8,460.3,813.3,497.7],
    [799.2,352.3,1036.3,323.2,1047.7,461.4,811.9,498.8],
    [798,351.8,1039.2,322.8,1050.6,462.5,810.6,499.7],
    [796.3,351.1,1043.2,322.2,1054.5,464,808.8,500.9],
    [795.1,350.4,1046.4,321.8,1057.7,465.1,807.4,501.7],
    [793.4,349.6,1050.7,321.3,1061.6,466.8,805.6,502.9],
    [791.6,348.6,1055.1,320.8,1065.9,468.4,803.7,504.3],
    [789.7,347.7,1059.6,320.2,1070.2,470.1,801.8,505.5],
    [788.3,346.9,1063.1,319.7,1073.7,471.3,800.3,506.4],
    [786.4,346,1067.7,319.1,1078,473.1,798.3,507.6],
    [784.6,344.9,1072.2,318.5,1082.3,474.8,796.1,508.8],
    [782.8,343.9,1076.7,318,1086.6,476.6,794.1,510],
    [781.3,343,1080.2,317.5,1090.1,478.1,792.5,510.9],
    [779.4,341.8,1084.9,317,1094.8,480,790.5,512.2],
    [777.5,340.7,1089.8,316.4,1099.5,481.9,788.4,513.5],
    [775.6,339.5,1094.7,315.8,1104.2,483.8,786.4,514.8],
    [774.2,338.6,1098.6,315.4,1107.9,485.3,784.8,515.8],
    [772.2,337.4,1103.5,314.9,1112.5,487.3,782.7,517.1],
    [770.4,336.1,1108.6,314.3,1117.1,489.5,780.7,518.4],
    [768.6,334.9,1113.7,313.7,1121.7,491.6,778.5,519.8],
    [767.2,333.8,1117.7,313.2,1125.2,493.3,776.8,520.9],
    [765.6,332.5,1122.8,312.6,1130.1,495.6,774.6,522.3],
    [763.9,331.1,1128,311.9,1135,497.9,772.6,523.6],
    [762.2,329.8,1133.2,311.3,1140.1,500.3,770.6,524.9],
    [760.8,328.7,1137.2,310.8,1143.8,502.2,769.1,525.8],
    [759.9,328.1,1139.9,310.5,1146.3,503.5,768.1,526.5],
    [758.7,327.1,1143.8,309.9,1149.7,505.3,766.7,527.4],
    [757.3,325.9,1147.7,309.2,1153.5,507.2,765.1,528.5],
    [755.5,324.4,1153.1,308.3,1158.4,509.7,763,529.7],
    [754,323.1,1157.4,307.6,1162.2,511.8,761.2,530.8],
    [752.2,321.8,1162.8,306.6,1167.1,514.4,758.9,532],
    [750.2,320.2,1168.4,305.6,1172.3,517.1,756.7,533.5],
    [748.3,318.6,1173.8,304.6,1177.5,519.7,754.4,534.9],
    [746.7,317.1,1178.2,303.7,1181.2,521.8,752.5,536.1],
    [744.9,315.4,1183.4,302.6,1186.2,524.6,749.9,537.5],
    [743,313.4,1188.8,301.5,1191.3,527.3,747.4,538.9],
    [741.1,311.5,1194.3,300.3,1196,530,744.8,540.2],
    [739.4,310,1198.9,299.3,1199.3,532.1,742.8,541.3],
    [737.1,308,1204.7,298,1203.9,534.8,740.1,542.9],
    [734.8,305.8,1210.2,296.6,1209.4,537.6,737.2,544.5],
    [732.5,303.6,1215.4,295,1214.8,540.5,734.2,546],
    [730.8,301.8,1219,293.8,1219,542.8,731.6,547],
    [727.8,299.5,1223.8,292.2,1223.9,545.4,728.6,548.6],
    [724.7,297,1229.2,290.6,1228.9,548.1,725.5,550],
    [721.4,294.3,1234.9,288.9,1233.8,550.5,722.8,551.7],
    [719.3,292.4,1239.7,287.3,1237.4,553,720.1,552.8],
    [716.2,289.8,1245.2,285.2,1242.4,555.6,716.6,554.7],
    [712.8,287.3,1250.7,283.1,1247.5,558.6,712.5,556.5],
    [709.1,284.7,1256.1,280.9,1252.5,561,708.7,558.5],
    [707.2,283.4,1258.7,279.7,1255.2,562.6,706.7,559.5],
    [704.9,282.2,1261,278.4,1257.5,563.8,704.9,560.1],
    [702.4,280.7,1263.9,277.3,1260.6,565.3,702.2,561.1],
    [698.2,278.1,1269.2,274.9,1265.4,567.7,697.9,562.8],
    [693.9,275.3,1274.9,272.4,1270.9,570.5,693.1,564.9],
    [689.2,272.6,1280.1,269.6,1275.6,572.8,689,567],
    [683.7,269.5,1285.8,266.5,1281.2,575.7,683.7,569.2],
    [678.3,266.5,1291.9,263,1286.8,578.4,678.3,571.6],
    [673.1,263.2,1297.8,259.7,1292.6,581.2,672.4,574],
    [668.7,261,1302.5,257.1,1297.3,583.3,668.1,576.1],
    [663,257.9,1308.5,254.2,1303.2,586,662.5,578.8],
    [657.1,254.7,1314.9,251.1,1309.5,589,656.9,581.7],
    [651.7,251.3,1321.4,247.9,1315.8,592,650.6,584.7],
    [647,248.6,1326.6,245.2,1321,594.5,645.6,587.1],
    [641,245.4,1333.3,241.9,1327.4,597.6,639.1,590.1],
    [634.3,242,1340.1,238.3,1334.2,600.9,632.9,593.4],
    [627.8,238.6,1347.1,234.7,1340.9,604.3,626.2,596.8],
    [622.5,235.5,1352.6,231.4,1346.6,607.2,620.8,599.6],
    [615.8,231.9,1359.6,228,1353.8,610.7,613.8,603],
    [608.6,228.3,1366.7,224.4,1361.1,614.3,607.3,606.6],
    [601.7,224.7,1373.9,221.1,1368.3,618.1,600.3,610.2],
    [596,221.7,1379.7,217.8,1374.1,621.1,594.9,613.2],
    [589,217.8,1387.3,213.8,1381.7,624.9,587.5,617],
    [581.6,214,1394.9,209.6,1389.3,628.9,580,620.9],
    [573.4,209.8,1403.6,205.3,1397.8,633.5,571.4,625.4],
    [568.4,207.6,1408.4,202.5,1402.8,636.2,566.4,628],
    [565.2,206,1411.9,200.9,1406.7,638.3,563.3,630],
    [560.8,203.7,1416.5,198.5,1411.2,640.9,558.9,632.5],
    [554,200.3,1423.6,194.8,1417.9,645,551.9,636.2],
    [545.3,195.8,1432.1,190.3,1426,649.4,543.4,640.7],
    [538.9,192.5,1438.8,186.8,1432.5,653,537.1,644.3],
    [531.5,188.7,1446.5,183.2,1440.4,657.2,529.7,648.7],
    [523.7,185.1,1454.3,179.1,1448.2,661.7,522,653.2],
    [515.7,181.4,1462.2,175.2,1456.3,666.2,514,657.7],
    [509.2,178.3,1468.6,171.7,1462.8,669.8,507.5,661.3],
    [501.2,174.6,1476.6,167.6,1470.8,674.4,499.2,665.9],
    [492.8,170.9,1484.7,163.5,1478.7,679.1,490.9,670.5],
    [484.6,167.3,1492.9,159.5,1486.6,683.9,482.8,675.1],
    [478.4,164.3,1499.2,156.5,1493,687.6,476.2,678.9],
    [470.5,160.4,1507.3,152.8,1501,692.3,468,683.8],
    [462.3,156.6,1515.4,149,1509.1,697.2,459.6,688.8],
    [454,152.5,1523.7,144.8,1517.2,702,451.2,693.5],
    [447.2,149.6,1530.1,141.3,1523.5,705.7,444.7,697.2],
    [439.4,145.9,1537.8,137.4,1531,710.2,436.9,701.5],
    [431.4,142.4,1545.5,133.5,1538.5,714.9,429,706.1],
    [423.7,138.7,1553.1,129.9,1546.2,719.3,421.3,710.6],
    [417.4,135.8,1559.1,126.9,1552.4,722.8,415.3,714.3],
    [409.6,132.3,1566.4,123.5,1559.8,727.1,407.7,718.6],
    [402.3,129,1573.5,120.2,1566.8,731.6,400.3,722.8],
    [395.2,125.7,1580.4,116.8,1573.6,735.7,392.8,726.7],
    [391.6,123.9,1583.7,115.2,1577.1,737.8,389,728.6],
    [387.9,122.2,1586.9,113.5,1580.7,739.7,385.4,730.4],
    [382.9,119.7,1591.6,111.3,1585.4,742.5,380,733.1],
    [376.6,116.7,1597.8,108,1591.5,746.2,373.6,736.6],
    [371.3,113.9,1602.9,105.3,1596.6,749.2,368.2,739.6],
    [368.6,112.7,1605.5,103.7,1599.4,750.9,365.8,741.2],
    [367.3,112.1,1606.7,103,1600.7,751.7,364.4,741.8],
    [366.6,111.8,1607.3,102.7,1601.4,752.3,363.8,742.1]
  ];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Per frame: [focusX, focusY, boxW, boxH, s], all as fractions of the frame.
  // Measured from the footage. focus = where to keep the camera centred;
  // box = what has to stay in view on narrow screens; s = how far the
  // footage has zoomed in, 0 to 1.
  const TRACK = [
    [0.5005,0.5334,0.2625,0.4593,0],[0.5003,0.5336,0.2625,0.4593,0],[0.4998,0.5338,0.2625,0.4593,0],[0.4994,0.5317,0.2625,0.4593,0],[0.4989,0.5296,0.2625,0.4593,0],
    [0.4982,0.5276,0.2625,0.4593,0],[0.4975,0.5255,0.2625,0.4593,0],[0.4968,0.5257,0.2625,0.4593,0],[0.4959,0.5259,0.2625,0.4593,0],[0.4952,0.5261,0.2625,0.4593,0],
    [0.4945,0.5241,0.2625,0.4593,0],[0.4938,0.522,0.2625,0.4593,0],[0.4932,0.5222,0.2625,0.4593,0],[0.4922,0.5226,0.2625,0.4593,0],[0.4915,0.523,0.2625,0.4593,0],
    [0.4908,0.5233,0.2625,0.4593,0],[0.4899,0.5235,0.2625,0.4593,0],[0.4892,0.5239,0.2625,0.4593,0],[0.4885,0.5243,0.2625,0.4593,0],[0.4876,0.5245,0.2625,0.4593,0],
    [0.4869,0.5247,0.2625,0.4593,0],[0.4863,0.5254,0.2633,0.46,0.0027],[0.4869,0.5262,0.266,0.4627,0.0126],[0.4873,0.5269,0.2683,0.4649,0.0206],[0.4876,0.5278,0.2705,0.467,0.0284],
    [0.488,0.5289,0.2727,0.4691,0.0362],[0.4882,0.5299,0.2752,0.4715,0.0447],[0.4884,0.5306,0.2777,0.4738,0.0532],[0.4888,0.5315,0.2801,0.4761,0.0615],[0.489,0.5324,0.2825,0.4784,0.0697],
    [0.4895,0.5331,0.285,0.4807,0.0778],[0.4898,0.5342,0.2876,0.4831,0.0866],[0.49,0.5351,0.29,0.4854,0.0945],[0.49,0.536,0.2927,0.4878,0.103],[0.4905,0.5369,0.2955,0.4905,0.1123],
    [0.4911,0.5379,0.2984,0.4931,0.1214],[0.4914,0.5387,0.301,0.4955,0.1296],[0.4915,0.5396,0.3036,0.4978,0.1378],[0.4919,0.5405,0.3064,0.5004,0.1466],[0.4923,0.5412,0.3093,0.5029,0.1552],
    [0.4926,0.5418,0.3118,0.5053,0.1631],[0.493,0.5426,0.3146,0.5078,0.1715],[0.4934,0.5434,0.3174,0.5102,0.1799],[0.4936,0.5438,0.32,0.5125,0.1875],[0.494,0.5444,0.3227,0.515,0.1956],
    [0.4947,0.5452,0.3257,0.5176,0.2043],[0.4953,0.5458,0.3285,0.52,0.2123],[0.496,0.5466,0.3314,0.5226,0.2208],[0.4965,0.5474,0.3344,0.5252,0.2292],[0.4972,0.5479,0.3373,0.5277,0.2375],
    [0.4979,0.5488,0.3407,0.5307,0.247],[0.4986,0.5493,0.3436,0.5332,0.255],[0.4992,0.55,0.3468,0.5359,0.2636],[0.4998,0.5506,0.3499,0.5385,0.2721],[0.5001,0.5511,0.353,0.5412,0.2805],
    [0.5008,0.5514,0.3563,0.544,0.2894],[0.5012,0.5515,0.3596,0.5468,0.2981],[0.502,0.552,0.3631,0.5497,0.3073],[0.5025,0.5525,0.3666,0.5527,0.3164],[0.5032,0.5527,0.3699,0.5554,0.3248],
    [0.5039,0.553,0.3738,0.5586,0.3348],[0.5047,0.5533,0.3779,0.562,0.3451],[0.5053,0.5536,0.382,0.5654,0.3553],[0.5061,0.554,0.3859,0.5685,0.3648],[0.5066,0.5544,0.3897,0.5717,0.3742],
    [0.5073,0.5548,0.3935,0.5748,0.3835],[0.5075,0.5547,0.3973,0.5778,0.3926],[0.5082,0.5549,0.4016,0.5812,0.4026],[0.5086,0.5547,0.4056,0.5844,0.412],[0.5094,0.5548,0.41,0.5879,0.4222],
    [0.5101,0.5549,0.4143,0.5914,0.4322],[0.5108,0.5551,0.4185,0.5947,0.4417],[0.5114,0.5549,0.423,0.5982,0.4519],[0.5122,0.5549,0.4278,0.6019,0.4624],[0.5127,0.5547,0.4325,0.6056,0.4728],
    [0.5133,0.5546,0.4374,0.6094,0.4835],[0.5135,0.5544,0.442,0.613,0.4935],[0.5138,0.5543,0.4473,0.617,0.5047],[0.5139,0.5543,0.4525,0.621,0.5157],[0.5138,0.554,0.4577,0.6249,0.5266],
    [0.5138,0.5535,0.4633,0.6291,0.538],[0.5138,0.5532,0.4686,0.6331,0.5489],[0.5138,0.553,0.4742,0.6373,0.56],[0.5135,0.5527,0.4799,0.6415,0.5713],[0.5135,0.5522,0.4857,0.6458,0.5828],
    [0.5138,0.5516,0.4921,0.6505,0.5952],[0.514,0.5511,0.4985,0.6552,0.6074],[0.5143,0.5504,0.5052,0.66,0.6201],[0.5143,0.5498,0.5115,0.6646,0.6319],[0.5142,0.5491,0.5176,0.669,0.6431],
    [0.5144,0.5482,0.5241,0.6736,0.6548],[0.514,0.5472,0.5305,0.6781,0.6662],[0.5141,0.5466,0.5368,0.6826,0.6775],[0.5139,0.5458,0.5433,0.6872,0.689],[0.5138,0.5448,0.5498,0.6917,0.7002],
    [0.5145,0.5437,0.5567,0.6964,0.7119],[0.5147,0.5425,0.5633,0.701,0.7231],[0.5152,0.5414,0.5702,0.7058,0.7347],[0.5156,0.5401,0.5769,0.7104,0.7458],[0.5157,0.5389,0.5836,0.7149,0.7567],
    [0.5162,0.5376,0.5906,0.7197,0.768],[0.5164,0.536,0.5975,0.7243,0.7789],[0.5171,0.5347,0.6046,0.729,0.7901],[0.5175,0.5332,0.6117,0.7338,0.8012],[0.5172,0.5315,0.6187,0.7384,0.812],
    [0.5171,0.53,0.6258,0.7431,0.8228],[0.5172,0.528,0.6328,0.7477,0.8333],[0.5172,0.5264,0.6398,0.7522,0.8437],[0.5167,0.5247,0.6465,0.7566,0.8536],[0.5165,0.5227,0.6536,0.7612,0.864],
    [0.5167,0.5205,0.661,0.766,0.8746],[0.5167,0.5183,0.668,0.7704,0.8846],[0.5162,0.5161,0.675,0.7749,0.8945],[0.5161,0.5141,0.6818,0.7792,0.9039],[0.5159,0.5119,0.6884,0.7834,0.9131],
    [0.5156,0.5099,0.6948,0.7874,0.9218],[0.515,0.5076,0.7012,0.7914,0.9305],[0.5149,0.5053,0.7075,0.7954,0.939],[0.5146,0.5034,0.7133,0.799,0.9468],[0.5142,0.5015,0.7188,0.8024,0.954],
    [0.514,0.4993,0.7241,0.8056,0.961],[0.5135,0.4979,0.7289,0.8086,0.9672],[0.513,0.4959,0.7335,0.8114,0.9732],[0.5125,0.4943,0.7375,0.8138,0.9783],[0.5118,0.4929,0.7411,0.816,0.9829],
    [0.5116,0.4917,0.7443,0.818,0.987],[0.5115,0.4904,0.7474,0.8199,0.991],[0.5117,0.4892,0.75,0.8215,0.9943],[0.5117,0.4881,0.7525,0.823,0.9973],[0.5118,0.4873,0.7546,0.8242,1]
  ];

  // ---------- frames ----------
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const large = window.innerWidth < window.innerHeight * 1.3 || window.innerWidth * dpr > 1400;
  const dir = 'assets/desk-intro/' + (large ? 'lg' : 'sm') + '/';
  const frames = new Array(COUNT);
  const ready = new Uint8Array(COUNT);

  // Coarse-to-fine order: first, last and every 16th frame arrive first.
  const order = [];
  const seen = new Uint8Array(COUNT);
  [0, LAST].concat([16, 8, 4, 2, 1].flatMap(step => {
    const list = []; for(let i = 0; i < COUNT; i += step) list.push(i); return list;
  })).forEach(i => { if(!seen[i]){ seen[i] = 1; order.push(i); } });

  let loading = false;
  function startLoading(){
    if(loading) return;
    loading = true;
    order.forEach(i => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { ready[i] = 1; if(isOpen()) requestDraw(); };
      img.src = dir + String(i).padStart(3, '0') + '.webp?v=8';
      frames[i] = img;
    });
  }
  function nearestReady(i){
    if(ready[i]) return i;
    for(let d = 1; d < COUNT; d++){
      if(i - d >= 0 && ready[i - d]) return i - d;
      if(i + d < COUNT && ready[i + d]) return i + d;
    }
    return -1;
  }

  // ---------- geometry ----------
  let W = 0, H = 0;
  const zf = new Float64Array(COUNT);   // apparent zoom of each frame vs frame 0
  let zEnd = 1, extraEnd = 1;
  function measure(){
    W = window.innerWidth; H = window.innerHeight;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if(canvas.width !== cw || canvas.height !== ch){ canvas.width = cw; canvas.height = ch; }
    // How much each frame has zoomed in on screen (drawn size x content zoom).
    const base = layout(0).dw * TRACK[0][2];
    for(let i = 0; i < COUNT; i++){
      zf[i] = layout(i).dw * TRACK[i][2] / base;
      if(i && zf[i] <= zf[i - 1]) zf[i] = zf[i - 1] + 1e-6;
    }
    // Extra zoom past the last frame so the screen covers the viewport.
    const L = layout(LAST);
    const sw = L.dw * SCREEN.w / IMG_W, sh = L.dh * SCREEN.h / IMG_H;
    extraEnd = Math.max(1, OVERSCAN * Math.max(W / sw, H / sh));
    zEnd = zf[LAST] * extraEnd;
  }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
  const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function cubicBezier(x1, y1, x2, y2){
    const bx = t => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
    const by = t => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
    return x => {
      let lo = 0, hi = 1;
      for(let k = 0; k < 24; k++){ const m = (lo + hi) / 2; if(bx(m) < x) lo = m; else hi = m; }
      return by((lo + hi) / 2);
    };
  }
  const liftEase = cubicBezier(0.66, 0, 0.24, 1);   // lock-screen swipe: quick start, long glide

  // Opening pull-back: the first frames are shown at OPEN_ZOOM of their
  // normal size, easing back to full size by frame OPEN_END.
  const OPEN_ZOOM = 0.75, OPEN_END = 32;
  function openZoom(i){
    if(i >= OPEN_END) return 1;
    const u = i / OPEN_END, e = u * u * (3 - 2 * u);
    return OPEN_ZOOM + (1 - OPEN_ZOOM) * e;
  }

  // Where to put frame i. Wide screens cover the stage, cropping around the
  // focus point; narrow screens fit the box and dissolve the frame's edges.
  function layout(i){
    const t = TRACK[i];
    const z = openZoom(i);
    if(W / H >= 1.3){
      const cover = Math.max(W / IMG_W, H / IMG_H);
      const sc = cover * z;
      const dw = IMG_W * sc, dh = IMG_H * sc;
      if(z < 1){
        const cw = IMG_W * cover, ch = IMG_H * cover;
        const cx = Math.min(0, Math.max(W - cw, W / 2 - t[0] * cw)) + t[0] * cw;
        const cy = Math.min(0, Math.max(H - ch, H / 2 - t[1] * ch)) + t[1] * ch;
        return { x: cx - t[0] * dw, y: cy - t[1] * dh, dw, dh, feather: true };
      }
      const x = Math.min(0, Math.max(W - dw, W / 2 - t[0] * dw));
      const y = Math.min(0, Math.max(H - dh, H / 2 - t[1] * dh));
      return { x, y, dw, dh, feather: false };
    }
    const fill = 0.62 + (0.94 - 0.62) * t[4];
    const sc = z * Math.min(W * fill / (t[2] * IMG_W), H * 0.7 / (t[3] * IMG_H));
    const dw = IMG_W * sc, dh = IMG_H * sc;
    return { x: W / 2 - t[0] * dw, y: H * 0.5 - t[1] * dh, dw, dh, feather: true };
  }

  // Camera at progress z (0 = desk, 1 = screen fills the window).
  function placement(z){
    const Z = Math.exp(clamp01(z) * Math.log(zEnd));
    if(Z <= zf[LAST]){
      let lo = 0, hi = LAST;
      while(lo < hi){ const m = (lo + hi + 1) >> 1; if(zf[m] <= Z) lo = m; else hi = m - 1; }
      const L = layout(lo); L.i = lo; return L;
    }
    const L = layout(LAST);
    const k = Z / zf[LAST];
    const m = extraEnd > 1 ? Math.log(k) / Math.log(extraEnd) : 1;
    const sc0 = L.dw / IMG_W, sc = sc0 * k;
    const scx = SCREEN.x + SCREEN.w / 2, scy = SCREEN.y + SCREEN.h / 2;
    const c0x = L.x + scx * sc0, c0y = L.y + scy * sc0;
    const cx = c0x + (W / 2 - c0x) * m, cy = c0y + (H / 2 - c0y) * m;
    return { i: LAST, x: cx - scx * sc, y: cy - scy * sc, dw: IMG_W * sc, dh: IMG_H * sc, feather: L.feather && k < 1.04 };
  }

  function featherEdge(x0, y0, x1, y1, rx, ry, rw, rh){
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }

  // ---------- painting ----------
  let camZ = 0, painted = false;
  function draw(z){
    if(z !== undefined) camZ = z;
    const P = placement(camZ);
    const i = nearestReady(P.i);
    if(i < 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(frames[i], P.x, P.y, P.dw, P.dh);
    if(P.feather){
      const f = Math.min(P.dw, P.dh) * 0.14;
      const r = P.x + P.dw, b = P.y + P.dh;
      if(P.x > -1)  featherEdge(P.x, 0, P.x + f, 0, P.x - 1, P.y - 1, f + 1, P.dh + 2);
      if(r < W + 1) featherEdge(r, 0, r - f, 0, r - f, P.y - 1, f + 1, P.dh + 2);
      if(P.y > -1)  featherEdge(0, P.y, 0, P.y + f, P.x - 1, P.y - 1, P.dw + 2, f + 1);
      if(b < H + 1) featherEdge(0, b, 0, b - f, P.x - 1, b - f, P.dw + 2, f + 1);
    }
    placeScreen(i, P);
    if(camZ === 0) objects.style.transform = 'translate(' + P.x + 'px,' + P.y + 'px) scale(' + (P.dw / IMG_W) + ')';
    if(!painted){ painted = true; root.classList.add('is-painted'); }
  }
  let drawQueued = false;
  function requestDraw(){
    if(drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(() => { drawQueued = false; draw(); });
  }

  // ---------- helpers ----------
  function animate(dur, step){
    return new Promise(resolve => {
      let t0 = 0;
      function frame(now){
        if(!t0) t0 = now;
        const t = dur > 0 ? clamp01((now - t0) / dur) : 1;
        step(t);
        if(t < 1) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function emit(name, detail){ window.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); }
  function remember(){ try{ sessionStorage.setItem(STORE_KEY, '1'); }catch(e){} }

  // While the overlay is up, everything behind it is inert (not focusable).
  function setPageInert(on){
    Array.prototype.forEach.call(document.body.children, el => {
      if(el === root || el.tagName === 'SCRIPT') return;
      if(on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }

  // The lock screen pinned onto the iMac: same markup as the shutter, in a
  // box the size of the screen in the last frame (1239 x 642), so it looks
  // identical when the camera arrives full screen.
  if(screenEl){
    const src = shutter.querySelector('.desk-shutter__screen');
    screenEl.innerHTML = src.innerHTML;
    const st = shutter.querySelector('.desk-shutter__status');
    if(st) screenEl.appendChild(st.cloneNode(true));
    const bar = shutter.querySelector('.desk-shutter__bar');
    if(bar) screenEl.appendChild(bar.cloneNode(true));
  }
  // Homography taking the box (0,0)-(w,h) onto quad q, as a CSS matrix3d.
  function quadMatrix(w, h, q){
    const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
    const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / den, hh = (dx1 * sy - sx * dy1) / den;
    const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, c = x0;
    const d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3, f = y0;
    // unit square -> quad, then scale the box down to the unit square
    return 'matrix3d(' + [a / w, d / w, 0, g / w, b / h, e / h, 0, hh / h, 0, 0, 1, 0, c, f, 0, 1].join(',') + ')';
  }
  function placeScreen(i, P){
    if(!screenEl) return;
    const k = P.dw / IMG_W, Q = SCREEN_QUADS[i];
    // grow the quad a hair so no sliver of the old screen shows at its edges
    const cx = (Q[0] + Q[2] + Q[4] + Q[6]) / 4, cy = (Q[1] + Q[3] + Q[5] + Q[7]) / 4, grow = 1.006;
    const q = [];
    for(let n = 0; n < 8; n += 2){
      q.push(P.x + (cx + (Q[n] - cx) * grow) * k, P.y + (cy + (Q[n + 1] - cy) * grow) * k);
    }
    screenEl.style.transform = quadMatrix(SCREEN.w, SCREEN.h, q);
  }

  function updateClock(){
    const d = new Date();
    const time = (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
    const date = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    root.querySelectorAll('.desk-shutter__time').forEach(n => { n.textContent = time; });
    root.querySelectorAll('.desk-shutter__date').forEach(n => { n.textContent = date; });
  }
  function setShutter(y, opacity, shadow){
    shutter.style.transform = 'translate3d(0,' + (y * 100) + '%,0)';
    shutter.style.opacity = opacity;
    shutter.style.setProperty('--shutter-shadow', shadow || 0);
  }

  // ---------- states ----------
  // resting (at the desk) -> entering -> hidden (hero) -> leaving -> resting
  let state = 'hidden';
  let builtOnce = false;           // true after the first reveal: replays skip the build
  const isOpen = () => state !== 'hidden';

  function rest(){
    state = 'resting';
    root.classList.add('is-resting');
    root.classList.remove('is-moving', 'is-see-through', 'has-shutter');
  }

  function close(){
    state = 'hidden';
    root.classList.remove('is-open', 'is-resting', 'is-moving', 'is-see-through', 'has-shutter');
    root.style.opacity = '';
    setShutter(0, 0, 0);
    html.classList.add('intro-done');
    html.classList.remove('desk-lock');
    setPageInert(false);
    if(backBtn) backBtn.hidden = false;
    hideLine();
    remember();
  }

  async function enter(){
    if(state !== 'resting') return;
    state = 'entering';
    hopOut();
    root.classList.remove('is-resting');
    root.classList.add('is-moving', 'has-shutter');
    updateClock();
    setShutter(0, 0, 0);
    const replay = builtOnce;
    if(!reduceMotion){
      await animate(TIMING.zoomIn, t => {
        draw(easeInOutCubic(t));
        shutter.style.opacity = smooth((t - TIMING.fadeAt) / (1 - TIMING.fadeAt));
      });
      setShutter(0, 1, 0);
      await wait(TIMING.hold);
      root.classList.add('is-see-through');      // the hero shows through below the rising shutter
      await animate(TIMING.lift, t => {
        const e = liftEase(t);
        setShutter(-e, 1, Math.min(1, e * 5));
      });
    }
    close();
    builtOnce = true;
    emit('deskintro:revealed', { replay });
  }

  async function exit(){
    if(state !== 'hidden') return;
    state = 'leaving';
    startLoading();
    if(backBtn) backBtn.hidden = true;
    emit('deskintro:closing');
    measure();
    updateClock();
    root.classList.add('is-open', 'is-moving', 'is-see-through', 'has-shutter');
    html.classList.add('desk-lock');
    setPageInert(true);
    if(!reduceMotion){
      setShutter(-1, 1, 1);
      await animate(TIMING.drop, t => {
        const e = liftEase(t);
        setShutter(-(1 - e), 1, Math.min(1, (1 - e) * 5));
      });
    }
    // Behind the closed shutter: rewind the page so the hero is on top
    // when the visitor comes back in.
    html.classList.remove('desk-lock');
    window.scrollTo(0, 0);
    html.classList.add('desk-lock');
    draw(1);
    root.classList.remove('is-see-through');
    if(!reduceMotion){
      await animate(TIMING.unfade, t => { shutter.style.opacity = 1 - t; });
      root.classList.remove('has-shutter');
      await animate(TIMING.zoomOut, t => draw(1 - easeInOutCubic(t)));
    }
    draw(0);
    rest();
    showLine();
    root.focus({ preventScroll: true });
  }

  async function skip(){
    if(state !== 'resting') return;
    state = 'skipping';
    root.classList.remove('is-resting');
    if(!reduceMotion){
      await animate(TIMING.skipFade, t => { root.style.opacity = 1 - t; });
    }
    close();
    builtOnce = true;
    emit('deskintro:skip');
  }

  // ---------- bottom line: she runs in pulling the sentence ----------
  const line     = root.querySelector('.desk-intro__line');
  const hint     = root.querySelector('.desk-intro__hint');
  const hintText = root.querySelector('.desk-intro__hint-text');
  const runner   = root.querySelector('.desk-intro__runner');
  const hop      = root.querySelector('.desk-intro__runner-hop');
  const touchUI  = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  if(hintText) hintText.textContent = touchUI ? 'scroll or tap anywhere to unlock' : 'scroll or click anywhere to unlock';
  const LINE = { delay: 400, run: 880, textLag: 0.1 };   // ms / share of the run the sentence trails by
  let lineAnims = [];
  function stopLine(){ lineAnims.forEach(a => a.cancel()); lineAnims = []; }
  function showLine(){
    if(!line) return;
    stopLine();
    line.classList.remove('is-running', 'is-idle');
    root.classList.add('show-hint');
    if(reduceMotion || !line.animate){ line.classList.add('is-idle'); return; }
    // Start fully off the left edge: everything left of her right side.
    const r = line.getBoundingClientRect();
    const from = -(r.right + 10 + 25 + 24);
    line.classList.add('is-running');
    const out = 'cubic-bezier(.18,.8,.3,1)';
    lineAnims.push(
      // she leads, decelerating into her spot
      runner.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'none' }],
        { duration: LINE.run, easing: out }),
      // the sentence trails a little, then overshoots and settles
      hint.animate([
        { transform: 'translateX(' + (from - 22) + 'px)' },
        { transform: 'translateX(' + Math.round(from * 0.12 - 14) + 'px)', offset: 0.62 },
        { transform: 'translateX(5px)', offset: 0.86 },
        { transform: 'none' }
      ], { duration: LINE.run * (1 + LINE.textLag), easing: 'cubic-bezier(.25,.6,.35,1)' })
    );
    // she plants her feet: switch from the run bob to the idle bounce
    const runAnim = lineAnims[0];
    runAnim.finished.then(() => {
      line.classList.remove('is-running');
      line.classList.add('is-idle');
    }, () => {});
  }
  // Click / scroll: a quick hop as she leaves (the line fades via CSS).
  function hopOut(){
    if(!line || reduceMotion || !hop.animate) return;
    stopLine();
    line.classList.remove('is-running');
    hop.animate([
      { transform: 'none' },
      { transform: 'translateY(-14px)', offset: 0.45 },
      { transform: 'translateY(-4px)' }
    ], { duration: 340, easing: 'cubic-bezier(.3,.7,.4,1)' });
  }
  function hideLine(){ stopLine(); root.classList.remove('show-hint'); if(line) line.classList.remove('is-running', 'is-idle'); }

  // ---------- cursor tag ----------
  // A small pill that trails the mouse pointer with a slight lag.
  const tag = root.querySelector('.desk-intro__tag');
  if(tag && !touchUI){
    let tx = 0, ty = 0, cx = 0, cy = 0, tagRaf = 0, tagLast = 0, placed = false;
    const OFF_X = 16, OFF_Y = 20;            // below-right of the arrow tip
    const tagTick = now => {
      const dt = Math.min(48, now - (tagLast || now)); tagLast = now;
      const k = 1 - Math.exp(-dt / 55);
      cx += (tx - cx) * k; cy += (ty - cy) * k;
      tag.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      if(Math.abs(tx - cx) + Math.abs(ty - cy) > 0.3) tagRaf = requestAnimationFrame(tagTick);
      else { tagRaf = 0; tagLast = 0; }
    };
    root.addEventListener('pointermove', e => {
      if(e.pointerType !== 'mouse') return;
      const overUi = e.target.closest && e.target.closest('a, button, .desk-obj');
      root.classList.toggle('has-tag', !overUi);
      // keep it on screen near the right / bottom edges
      tx = Math.min(e.clientX + OFF_X, W - tag.offsetWidth - 8);
      ty = Math.min(e.clientY + OFF_Y, H - tag.offsetHeight - 8);
      if(!placed){ placed = true; cx = tx; cy = ty; }
      if(!tagRaf) tagRaf = requestAnimationFrame(tagTick);
    });
    document.addEventListener('mouseleave', () => root.classList.remove('has-tag'));
    root.addEventListener('pointerleave', () => root.classList.remove('has-tag'));
  }

  // ---------- input ----------
  stage.addEventListener('click', e => {
    if(e.target.closest('a, button, .desk-obj')) return;
    enter();
  });
  skipBtn.addEventListener('click', skip);
  if(backBtn) backBtn.addEventListener('click', exit);
  if(backBtn) ['pointerenter', 'focus'].forEach(t => backBtn.addEventListener(t, startLoading, { once: true }));

  // One scroll (wheel or swipe) starts the entry; while the overlay is up,
  // scrolling never reaches the page.
  window.addEventListener('wheel', e => {
    if(!isOpen()) return;
    e.preventDefault();
    if(Math.abs(e.deltaY) + Math.abs(e.deltaX) > 3) enter();
  }, { passive: false });
  let touchY = null;
  window.addEventListener('touchstart', e => {
    if(isOpen() && e.touches.length) touchY = e.touches[0].clientY;
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    if(!isOpen()) return;
    if(!e.target.closest || !e.target.closest('.desk-intro__skip')) e.preventDefault();
    if(touchY !== null && e.touches.length && Math.abs(e.touches[0].clientY - touchY) > 12){ touchY = null; enter(); }
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if(!isOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    const onButton = document.activeElement && document.activeElement.closest && document.activeElement.closest('button, a');
    if((k === 'Enter' || k === ' ') && onButton) return;          // let Skip intro / desk objects work
    if(['ArrowDown', 'PageDown', ' ', 'Enter', 'ArrowUp', 'PageUp', 'Home', 'End'].indexOf(k) > -1){
      e.preventDefault();
      if(k !== 'ArrowUp' && k !== 'PageUp' && k !== 'Home') enter();
    }
  });

  window.addEventListener('resize', () => { measure(); if(isOpen()) draw(); });

  // ---------- boot ----------
  root.tabIndex = -1;
  updateClock();
  measure();
  if(html.classList.contains('intro-done')){
    state = 'hidden';
    builtOnce = true;
    if(backBtn) backBtn.hidden = false;
    // Frames are only needed for "back to desk": fetch them once the page is idle.
    window.addEventListener('load', () => setTimeout(startLoading, 2500));
  }else{
    root.classList.add('is-open');
    setPageInert(true);
    startLoading();
    draw(0);
    rest();
    setTimeout(showLine, LINE.delay);
    setInterval(() => { if(isOpen()) updateClock(); }, 15000);
  }

  window.deskIntro = { enter, exit, skip, get state(){ return state; } };
  if(/[?&]debug\b/.test(location.search)){
    window.__deskIntro = z => { draw(clamp01(z)); return placement(camZ).i; };
  }
})();
