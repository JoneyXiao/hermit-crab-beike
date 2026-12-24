const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function statusWord(st, sleeping) {
  if (sleeping) return "sleep";
  if (st.full < 38) return "hungry";
  if (st.water < 38) return "thirsty";
  if (st.energy < 30) return "tired";
  if (st.mood < 40) return "bored";
  return "fine";
}

export function spontaneous(st, sleeping, hasTask) {
  if (sleeping) return pick(["Zzz…好舒服～", "呼……梦到大海了……", "别吵，我在贝壳屋里睡觉呢～"]);
  if (st.full < 40) return pick(["肚子饿了…有吃的吗？", "好想吃海藻小饼干～"]);
  if (st.water < 40) return pick(["有点口渴了…", "想喝水水～"]);
  if (st.energy < 30) return pick(["有点累了，想回贝壳屋躺躺。", "哈欠～"]);
  if (st.mood < 40) return pick(["主人，陪我玩一会儿嘛～", "有点无聊，想找人说说话。"]);
  if (hasTask) return pick(["我正在努力完成任务哦！", "任务交给我，放心吧！"]);
  return pick([
    "主人～我在这儿呢！",
    "今天的阳光真好呀～",
    "沙滩上的风吹着真舒服！",
    "要不要和我聊聊天？",
    "我的壳是不是很漂亮？✨",
    "横着走也是一种浪漫～",
  ]);
}

export function reply(text, st, sleeping, actionLabel, hasTask) {
  const t = (text || "").trim();
  const sw = statusWord(st, sleeping);
  const stateLine = {
    hungry: "不过我现在肚子有点饿了…",
    thirsty: "不过我有点口渴啦。",
    tired: "不过我有点累了，想回家歇会儿。",
    bored: "不过我有点无聊，想玩一会儿。",
    sleep: "（刚从贝壳屋里探出头）",
    fine: "我现在状态超好的！",
  }[sw];

  let r = "";
  let pending = null;
  let moodBoost = 2;
  let wake = false;

  if (/名字|你是谁|叫什么/.test(t)) {
    r = "我叫贝壳，是一只住在沙滩贝壳屋里的寄居蟹！";
  } else if (/你好|嗨|hello|hi|在吗|早上好|晚上好|下午好/i.test(t)) {
    r = pick(["主人好呀！我是贝壳～", "嗨嗨！见到你真开心！", "我在呢我在呢！"]);
  } else if (/饿|吃|饭|食物/.test(t)) {
    r = st.full < 50 ? "嗯嗯，我正想去吃点东西呢！" : "我现在还不饿，肚子鼓鼓的～";
    if (st.full < 50) pending = { type: "feed" };
  } else if (/渴|喝水|喝/.test(t)) {
    r = st.water < 50 ? "是有点渴了，我去水塘喝一口！" : "我不渴，刚刚才喝过水～";
    if (st.water < 50) pending = { type: "water" };
  } else if (/回家|回去|睡觉|休息/.test(t)) {
    if (sleeping) r = "我已经在家啦，呼呼～";
    else {
      r = "好～我回我的贝壳屋休息啦。";
      pending = { type: "home" };
    }
  } else if (/玩|游戏|泡泡/.test(t)) {
    r = "好耶！我们一起玩！";
    pending = { type: "play" };
  } else if (/任务|干活|帮忙|捡/.test(t)) {
    if (hasTask) r = "我正在做任务呢，马上就好！";
    else {
      r = "没问题，交给我！";
      pending = { type: "task" };
    }
  } else if (/累|困/.test(t)) {
    r = st.energy < 40 ? "是呀，我有点累了，想回贝壳屋睡一觉。" : "我不累，我还能再爬好多圈！";
  } else if (/喜欢|爱你|可爱|漂亮|棒|厉害/.test(t)) {
    r = pick(["嘿嘿，被夸了好害羞～💗", "主人最好了！我也最喜欢你！", "谢谢主人，我会继续加油的！"]);
    moodBoost = 8;
  } else if (/干嘛|做什么|在做|干什么|忙什么/.test(t)) {
    r = "我现在的状态是「" + actionLabel + "」。" + stateLine;
  } else if (/心情|开心|难过/.test(t)) {
    r = st.mood > 60 ? "我很开心呀，因为有主人陪着！" : "有一点点小情绪，主人陪我说说话就好啦。";
  } else if (/笑话|故事/.test(t)) {
    r = pick([
      "为什么寄居蟹不迷路？因为它走到哪儿都背着家！",
      "寄居蟹搬家最快，因为房子一直在背上～",
      "小螃蟹对大螃蟹说：我们横着走，是为了不撞到对方的心！",
    ]);
  } else if (/再见|拜拜/.test(t)) {
    r = "主人再见～我会在沙滩上等你回来的！";
  } else if (/过来|来这里|到我/.test(t)) {
    r = "来啦来啦！";
    pending = { type: "come" };
  } else {
    r = pick(["嗯嗯，我听到啦！", "原来是这样呀～", "主人说的我记住了！", "嘿嘿，和主人聊天真开心。"]) + stateLine;
  }

  if (sleeping && pending) wake = true;
  if (sleeping && !/回家|回去|睡觉|休息/.test(t)) wake = true;
  return { text: r, pending, moodBoost, wake };
}
