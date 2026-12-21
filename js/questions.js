/* ============================================
 * questions.js — 出题引擎（拼音 / 英语 / 数学）
 * 依据科目 + 年级自动生成题目；支持自定义题库混入
 * 题目结构：{ text, sub, options, answer, tip, kp, input }
 *   - input=true 时为输入题（answer 为字符串）
 *   - 否则为选择题（answer 为正确选项文本）
 * ============================================ */
'use strict';

// 安全存储封装：localStorage 被浏览器禁用时（如沙箱 iframe）自动降级为内存存储，
// 保证游戏永不因存储问题卡死（本局数据仍在，仅刷新后不保留）
const SafeStore = {
  _mem: {},
  get(k) { try { return localStorage.getItem(k); } catch (e) { return this._mem[k] !== undefined ? this._mem[k] : null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { this._mem[k] = v; } },
  remove(k) { try { localStorage.removeItem(k); } catch (e) { delete this._mem[k]; } },
};

const QuestionEngine = {

  config: {
    subject: 'pinyin',   // pinyin | english | math
    grade: 4,            // 1-6
    answerMode: 'choice', // choice | input（仅英语"看中文拼英语"受影响）
    battleSpeed: true,   // 对战模式比拼答题速度
  },

  // 自定义题库（localStorage 加载 + 手动导入）
  custom: { pinyinChars: [], englishWords: [], mathQuestions: [] },

  _rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  _ri(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); },
  _shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },

  _choice(text, sub, correct, distractors, tip, kp) {
    const options = this._shuffle([correct, ...distractors].map(String));
    return { text, sub, options, answer: String(correct), tip: tip || '', kp, input: false };
  },
  _input(text, sub, answer, tip, kp) {
    return { text, sub, options: null, answer: String(answer), tip: tip || '', kp, input: true };
  },

  // ==================== 拼音 ====================
  _genPinyin(grade) {
    const P = BANKS.pinyin;
    const allYunmu = P.yunmu_single.concat(P.yunmu_compound);
    const types = ['char2p', 'p2char', 'classify', 'spell'];
    if (grade >= 2) types.push('zhengti', 'sanpin');
    if (grade >= 3) types.push('sanpin', 'biaodiao');
    const t = this._rand(types);

    if (t === 'char2p') { // 给汉字选拼音
      const pool = this.custom.pinyinChars.length && Math.random() < 0.5 ? this.custom.pinyinChars : P.chars;
      const w = this._rand(pool);
      const others = pool.filter(x => x.p !== w.p);
      const ds = this._shuffle(others).slice(0, 3).map(x => x.p);
      return this._choice(`" ${w.h} " 的正确拼音是？`, '给汉字选拼音', w.p, ds.length === 3 ? ds : P.chars.slice(0, 3).map(x => x.p), '', '拼音标注');
    }
    if (t === 'p2char') { // 给拼音选汉字
      const pool = this.custom.pinyinChars.length && Math.random() < 0.5 ? this.custom.pinyinChars : P.chars;
      const w = this._rand(pool);
      const ds = this._shuffle(pool.filter(x => x.h !== w.h)).slice(0, 3).map(x => x.h);
      return this._choice(`拼音" ${w.p} "对应的汉字是？`, '给拼音选汉字', w.h, ds, '', '拼音认读');
    }
    if (t === 'classify') { // 声母/韵母/整体认读分类
      const items = [
        { v: this._rand(P.shengmu), c: '声母' },
        { v: this._rand(allYunmu), c: '韵母' },
        { v: this._rand(P.zhengti), c: '整体认读音节' },
      ];
      const it = this._rand(items);
      return this._choice(`" ${it.v} " 属于哪一类？`, '字母分类', it.c, ['声母', '韵母', '整体认读音节'].filter(x => x !== it.c), '整体认读音节要整体记忆，不用拼读。', '拼音分类');
    }
    if (t === 'spell') { // 声母+韵母拼读组合
      const s = this._rand(P.shengmu.filter(x => x.length <= 1));
      const y = this._rand(allYunmu);
      const correct = s + y;
      const ds = [y + s, s + this._rand(allYunmu.filter(x => x !== y)), this._rand(P.zhengti)].filter(x => x !== correct);
      const two = P.yunmu_compound.includes(y);
      return this._choice(`声母" ${s} "和韵母" ${y} "拼在一起是？`, '拼音组合', correct, ds.slice(0, 3), two ? BANKS.pinyin.koujue.liangpin : '', '拼读组合');
    }
    if (t === 'zhengti') { // 找出整体认读音节
      const zt = this._rand(P.zhengti);
      const ds = [];
      while (ds.length < 3) {
        const s = this._rand(P.shengmu), y = this._rand(allYunmu);
        const c = s + y; if (c !== zt && !P.zhengti.includes(c) && !ds.includes(c)) ds.push(c);
      }
      return this._choice('下面哪一个是整体认读音节？', '整体认读', zt, ds, BANKS.pinyin.koujue.zhengti, '整体认读音节');
    }
    if (t === 'sanpin') { // 三拼音节判断
      const san = ['guā','huá','xià','jiā','kuài','shuō','guǒ','huā','jiǎo','xióng','zuò','huài'];
      const liang = ['bā','mǔ','dà','tì','nǚ','lè','pó','fǎ','sì','bǐ','mǎ','tè'];
      const pickSan = Math.random() < 0.5;
      const correct = pickSan ? this._rand(san) : this._rand(liang);
      const ds = this._shuffle(pickSan ? liang : san).slice(0, 3);
      return this._choice('下面哪一个音节是' + (pickSan ? '三' : '两') + '拼音节？', '拼读判断', correct, ds, BANKS.pinyin.koujue.sanpin, '三拼音节');
    }
    // biaodiao 标调规则
    const pairs = [['iu', 'u'], ['ui', 'i'], ['ao', 'a'], ['ou', 'o']];
    const pr = this._rand(pairs);
    return this._choice(`" ${pr[0]} " 两个字母并列时，声调应标在谁上面？`, '标调规则', pr[1], pr[0].split('').filter(x => x !== pr[1]), BANKS.pinyin.koujue.biaodiao, '标调规则');
  },

  // ==================== 英语 ====================
  _genEnglish(grade) {
    let pool = BANKS.english.filter(w => w.grade <= grade);
    if (pool.length < 8) pool = BANKS.english.filter(w => w.grade <= grade + 1);
    const words = this.custom.englishWords.length ? this.custom.englishWords.concat(pool) : pool;

    // 输入模式：看中文拼英语
    if (this.config.answerMode === 'input' && Math.random() < 0.6) {
      const w = this._rand(words);
      return this._input(`请拼写：" ${w.zh} " 的英语单词`, '看中文拼英语', w.en, '', '英译拼写');
    }
    const t = Math.random() < 0.5 ? 'e2z' : 'z2e';
    const w = this._rand(words);
    const others = words.filter(x => x.zh !== w.zh && x.en !== w.en);
    const ds = this._shuffle(others).slice(0, 3);
    if (t === 'e2z') {
      return this._choice(`" ${w.en} " 的中文意思是？`, '看英文选中文', w.zh, ds.map(x => x.zh), '', '英译中');
    }
    return this._choice(`" ${w.zh} " 的英语是？`, '看中文选英语', w.en, ds.map(x => x.en), '', '中译英');
  },

  // ==================== 数学 ====================
  _genMath(grade) {
    // 自定义数学题 50% 概率混入
    if (this.custom.mathQuestions.length && Math.random() < 0.5) {
      const q = this._rand(this.custom.mathQuestions);
      return { text: q.q, sub: '自定义题库', options: null, answer: String(q.a), tip: '', kp: q.kp || '自定义', input: true };
    }
    const g = grade;
    if (g === 1) {
      const t = Math.random() < 0.5 ? 'a10' : 'a20';
      if (t === 'a10') {
        const a = this._ri(1, 9), b = this._ri(1, 9 - a + 1);
        return Math.random() < 0.5
          ? this._input(`${a} + ${b} = ?`, '10以内加法', a + b, '', '10以内加减法')
          : this._input(`${a + b} - ${a} = ?`, '10以内减法', b, '', '10以内加减法');
      }
      const a = this._ri(5, 18), b = this._ri(2, 20 - a);
      return Math.random() < 0.5
        ? this._input(`${a} + ${b} = ?`, '20以内加法', a + b, '', '20以内加减法')
        : this._input(`${a + b} - ${b} = ?`, '20以内减法', a, '', '20以内加减法');
    }
    if (g === 2) {
      if (Math.random() < 0.5) { // 100以内加减
        const a = this._ri(11, 89), b = this._ri(11, 99 - a);
        return Math.random() < 0.5
          ? this._input(`${a} + ${b} = ?`, '100以内加法', a + b, '', '100以内加减法')
          : this._input(`${a + b} - ${b} = ?`, '100以内减法', a, '', '100以内加减法');
      }
      const a = this._ri(2, 9), b = this._ri(2, 9); // 表内乘法
      return this._input(`${a} × ${b} = ?`, '表内乘法', a * b, BANKS.math.koujue.chengfa, '表内乘法');
    }
    if (g === 3) {
      if (Math.random() < 0.5) { // 表内除法
        const a = this._ri(2, 9), b = this._ri(2, 9);
        return this._input(`${a * b} ÷ ${a} = ?`, '表内除法', b, BANKS.math.koujue.chufa, '表内除法');
      }
      const a = this._ri(2, 9), b = this._ri(2, 9), c = this._ri(2, 20); // 两步混合
      return this._input(`${a} × ${b} + ${c} = ?`, '两步混合运算', a * b + c, BANKS.math.koujue.yunsuan, '四则混合运算');
    }
    if (g === 4) { // 北师大版四年级上册：大数 / 线与角 / 整数乘法(二) / 运算律 / 运用数量关系解决问题
      const t = Math.random();
      if (t < 0.06) { // (a+b)×c
        const a = this._ri(2, 15), b = this._ri(2, 15), c = this._ri(2, 6);
        return this._input(`(${a} + ${b}) × ${c} = ?`, '带括号混合运算', (a + b) * c, BANKS.math.koujue.yunsuan, '四则混合运算');
      }
      if (t < 0.12) { // a×b − c÷d
        const d = this._ri(2, 6), c = d * this._ri(2, 6), a = this._ri(3, 9), b = this._ri(3, 9);
        return this._input(`${a} × ${b} − ${c} ÷ ${d} = ?`, '乘除混合运算', a * b - c / d, BANKS.math.koujue.yunsuan, '四则混合运算');
      }
      if (t < 0.16) { // 倍数应用题
        const p = this._ri(2, 6), q = this._ri(2, 6);
        return this._input(`果园里有 ${p} 棵桃树，梨树的棵数是桃树的 ${q} 倍，梨树有多少棵？`, '倍数应用题', p * q, '', '简单应用题');
      }
      if (t < 0.40) return this._genOpLaws();       // 运算律 ~24%
      if (t < 0.58) return this._genBigNumbers();   // 认识更大的数 ~18%
      if (t < 0.72) return this._genAngles();       // 线与角 ~14%
      if (t < 0.84) return this._genMul2();         // 整数乘法（二） ~12%
      return this._genQuantity();                   // 运用数量关系解决问题 ~16%
    }
    if (g === 5) { // 小数加减
      const a = (this._ri(10, 900) / 10).toFixed(1), b = (this._ri(10, 900) / 10).toFixed(1);
      const A = parseFloat(a), B = parseFloat(b);
      return Math.random() < 0.5
        ? this._input(`${a} + ${b} = ?`, '小数加法', +(A + B).toFixed(2), '', '小数加减法')
        : this._input(`${Math.max(A, B)} − ${Math.min(A, B)} = ?`, '小数减法', +Math.abs(A - B).toFixed(2), '', '小数加减法');
    }
    // g >= 6：混合运算 + 行程应用题
    const t = Math.random();
    if (t < 0.4) {
      const a = this._ri(2, 20), b = this._ri(2, 9), c = this._ri(2, 9), d = this._ri(2, 5);
      return this._input(`${a} × ${b} + ${c} × ${d} = ?`, '多步混合运算', a * b + c * d, BANKS.math.koujue.yunsuan, '四则混合运算');
    }
    const v = this._ri(20, 60), h = this._ri(2, 5); // 行程
    return this._input(`一辆汽车每小时行驶 ${v} 千米，行驶了 ${h} 小时，一共行驶多少千米？`, '行程应用题', v * h, '', '简单应用题');
  },

  // ==================== 四年级下册：运算律 ====================
  // 覆盖：加法交换律/结合律、乘法交换律/结合律/分配律、减法的性质
  _genOpLaws() {
    const t = this._rand(['addNice', 'mulNice', 'distributive', 'minusNice', 'lawName', 'fillBlank']);

    if (t === 'addNice') { // 加法交换律 + 结合律 凑整
      const p = this._ri(11, 88), q = 100 - p, c = this._ri(11, 89);
      return this._input(`${p} + ${c} + ${q} = ?`, '加法简便计算', 100 + c, '', '运算律·加法');
    }
    if (t === 'mulNice') { // 乘法交换律 + 结合律 凑整
      const pair = this._rand([[25, 4], [125, 8], [50, 2], [20, 5]]);
      const p = pair[0], q = pair[1], a = this._ri(2, 9);
      return this._input(`${a} × ${p} × ${q} = ?`, '乘法简便计算', a * p * q, '', '运算律·乘法');
    }
    if (t === 'distributive') { // 乘法分配律（逆用）
      const c = this._rand([12, 15, 16, 24, 25, 35, 45]);
      const a = this._ri(11, 89), b = 100 - a;
      return this._input(`${a} × ${c} + ${b} × ${c} = ?`, '乘法分配律简便计算', 100 * c, '', '运算律·乘法分配律');
    }
    if (t === 'minusNice') { // 减法的性质：连续减两个数 = 减去它们的和
      const b = this._ri(11, 89), c = 100 - b, a = this._ri(150, 500);
      return this._input(`${a} − ${b} − ${c} = ?`, '连减简便计算', a - 100, '', '运算律·减法性质');
    }
    if (t === 'lawName') { // 认识运算律（选择题）
      const laws = [
        ['加法交换律', 'a + b = b + a'],
        ['加法结合律', '(a + b) + c = a + (b + c)'],
        ['乘法交换律', 'a × b = b × a'],
        ['乘法结合律', '(a × b) × c = a × (b × c)'],
        ['乘法分配律', '(a + b) × c = a × c + b × c'],
        ['减法的性质', 'a − b − c = a − (b + c)'],
      ];
      const law = this._rand(laws);
      const ds = this._shuffle(laws.filter(x => x[0] !== law[0])).slice(0, 3).map(x => x[0]);
      return this._choice(`等式「${law[1]}」运用的是什么运算律？`, '认识运算律', law[0], ds, '', '运算律·辨析');
    }

    // fillBlank：根据运算律填数
    const kind = this._rand(['addSwap', 'addAssoc', 'mulSwap', 'mulDist']);
    if (kind === 'addSwap') {
      const a = this._ri(11, 45), b = this._ri(46, 99 - a);
      return this._input(`根据加法交换律：${a} + ${b} = ${b} + ( )，( )里应填几？`, '运算律填空', a, '', '运算律·加法');
    }
    if (kind === 'addAssoc') {
      const a = this._ri(11, 60), b = this._ri(11, 60), c = this._ri(11, 60);
      return this._input(`根据加法结合律：(${a} + ${b}) + ${c} = ${a} + (${b} + ( ))，( )里应填几？`, '运算律填空', c, '', '运算律·加法');
    }
    if (kind === 'mulSwap') {
      const a = this._ri(2, 9);
      let b = this._ri(2, 9); if (b === a) b = a === 9 ? 1 : a + 1;
      return this._input(`根据乘法交换律：${a} × ${b} = ${b} × ( )，( )里应填几？`, '运算律填空', a, '', '运算律·乘法');
    }
    // mulDist
    const a = this._ri(2, 9), c = this._ri(2, 9);
    let d = this._ri(2, 9); if (d === c) d = c === 9 ? 8 : c + 1;
    return this._input(`根据乘法分配律：${a} × (${c} + ${d}) = ${a} × ${c} + ${a} × ( )，( )里应填几？`, '运算律填空', d, '', '运算律·乘法分配律');
  },

  // ==================== 四年级上册：认识更大的数 ====================
  _genBigNumbers() {
    const t = this._rand(['wan', 'yi', 'round', 'compare', 'compose']);

    if (t === 'wan') { // 改写成用“万”作单位
      const w = this._ri(11, 999);
      return this._input(`${w * 10000} 改写成用「万」作单位的数是 ( ) 万。`, '大数改写', w, '', '大数·改写');
    }
    if (t === 'yi') { // 改写成用“亿”作单位
      const y = this._ri(11, 99);
      return this._input(`${y * 100000000} 改写成用「亿」作单位的数是 ( ) 亿。`, '大数改写', y, '', '大数·改写');
    }
    if (t === 'round') { // 四舍五入到万位
      const base = this._ri(11, 98), extra = this._ri(1, 9999);
      const num = base * 10000 + extra;
      const ans = extra >= 5000 ? base + 1 : base;
      return this._input(`${num} 四舍五入到万位约是 ( ) 万。`, '求近似数', ans, '', '大数·近似数');
    }
    if (t === 'compare') { // 大数比较大小
      let a = this._ri(100, 999) * 10000 + this._ri(0, 9999);
      let b = this._ri(100, 999) * 10000 + this._ri(0, 9999);
      while (b === a) b = this._ri(100, 999) * 10000 + this._ri(0, 9999);
      const ans = a > b ? '>' : '<';
      return this._choice(`比较大小：${a} ○ ${b}，○ 里应填什么？`, '大数比较大小', ans, ['>', '<', '='].filter(x => x !== ans), '', '大数·比较大小');
    }
    // compose：数的组成
    const places = [[10000000, '千万'], [1000000, '百万'], [100000, '十万'], [10000, '万'], [1000, '千'], [100, '百'], [10, '十'], [1, '个']];
    const picked = this._shuffle(places).slice(0, 3);
    const comps = picked.map(([v, name]) => ({ v, name, d: this._ri(1, 9) }));
    const correct = comps.reduce((s, c) => s + c.d * c.v, 0);
    const desc = comps.map(c => `${c.d} 个${c.name}`).join('、');
    const wrong = new Set();
    let guard = 0;
    while (wrong.size < 3 && guard++ < 80) {
      const c = this._rand(comps);
      const nv = Math.random() < 0.5 ? c.v * 10 : Math.floor(c.v / 10);
      if (!nv) continue;
      const cand = correct - c.d * c.v + c.d * nv;
      if (cand > 0 && cand !== correct && !wrong.has(cand)) wrong.add(cand);
    }
    let k = 1;
    while (wrong.size < 3) {
      const cand = correct + k * 1000;
      if (cand !== correct && !wrong.has(cand)) wrong.add(cand);
      k++;
    }
    return this._choice(`一个数由 ${desc} 组成，这个数是？`, '数的组成', correct, [...wrong], '', '大数·数的组成');
  },

  // ==================== 四年级上册：线与角 ====================
  _genAngles() {
    const t = this._rand(['complement', 'classify', 'triangle', 'concept']);

    if (t === 'complement') { // 直角/平角/周角的剩余角度
      const kind = this._rand(['right', 'straight', 'round']);
      if (kind === 'right') {
        const x = this._ri(10, 80);
        return this._input(`一个直角减去 ${x}° 的角，剩下的角是多少度？`, '角度计算', 90 - x, '', '线与角·角度计算');
      }
      if (kind === 'straight') {
        const x = this._ri(15, 165);
        return this._input(`一个平角减去 ${x}° 的角，剩下的角是多少度？`, '角度计算', 180 - x, '', '线与角·角度计算');
      }
      const x = this._ri(20, 340);
      return this._input(`一个周角减去 ${x}° 的角，剩下的角是多少度？`, '角度计算', 360 - x, '', '线与角·角度计算');
    }
    if (t === 'classify') { // 角的分类
      const kinds = [['锐角', this._ri(10, 80)], ['直角', 90], ['钝角', this._ri(100, 170)], ['平角', 180], ['周角', 360]];
      const [name, deg] = this._rand(kinds);
      const ds = this._shuffle(['锐角', '直角', '钝角', '平角', '周角'].filter(x => x !== name)).slice(0, 3);
      return this._choice(`一个 ${deg}° 的角是什么角？`, '角的分类', name, ds, '', '线与角·角的分类');
    }
    if (t === 'triangle') { // 一副三角板拼角
      const pairs = [[30, 45], [45, 60], [45, 90], [30, 90], [60, 90], [90, 90]];
      const pr = this._rand(pairs);
      return this._input(`用一副三角板拼角：${pr[0]}° 的角和 ${pr[1]}° 的角拼在一起，是多少度？`, '三角板拼角', pr[0] + pr[1], '', '线与角·三角板');
    }
    // concept：线/垂直/平行概念选择
    const bank = [
      { q: '下面关于线段的说法，正确的是？', a: '线段有两个端点，可以量出长度',
        d: ['线段只有一个端点', '线段可以向两端无限延伸', '线段没有端点'] },
      { q: '下面关于射线的说法，正确的是？', a: '射线只有一个端点，可以向一端无限延伸',
        d: ['射线有两个端点', '射线可以向两端无限延伸', '射线没有端点'] },
      { q: '下面关于直线的说法，正确的是？', a: '直线没有端点，可以向两端无限延伸',
        d: ['直线只有一个端点', '直线有两个端点', '直线可以量出长度'] },
      { q: '下面关于垂直的说法，正确的是？', a: '两条直线相交成直角，这两条直线互相垂直',
        d: ['两条直线相交，就一定互相垂直', '两条直线互相垂直，它们一定不相交', '两条直线相交成锐角，这两条直线互相垂直'] },
      { q: '下面关于平行的说法，正确的是？', a: '同一平面内不相交的两条直线互相平行',
        d: ['两条直线相交，它们就互相平行', '两条互相平行的直线一定相交', '两条平行线之间的距离不相等'] },
    ];
    const item = this._rand(bank);
    return this._choice(item.q, '线的认识', item.a, item.d, '', '线与角·概念');
  },

  // ==================== 四年级上册：整数乘法（二） ====================
  _genMul2() {
    const t = this._rand(['mul3x2', 'change', 'estimate', 'pattern']);

    if (t === 'mul3x2') { // 三位数 × 两位数
      const a = this._ri(101, 999), b = this._ri(11, 99);
      return this._input(`${a} × ${b} = ?`, '三位数乘两位数', a * b, '', '整数乘法·三位数乘两位数');
    }
    if (t === 'change') { // 积的变化规律
      const a = this._ri(12, 49), b = this._ri(11, 49), k = this._rand([2, 3, 4, 5, 10]);
      return this._input(`已知 ${a} × ${b} = ${a * b}，那么 ${a * k} × ${b} = ?`, '积的变化规律', a * b * k, '', '整数乘法·积的变化规律');
    }
    if (t === 'estimate') { // 估算
      const a = this._ri(2, 9) * 100 + this._ri(-3, 3);
      const b = this._ri(2, 9) * 10 + this._ri(-2, 2);
      const ans = Math.round(a / 100) * 100 * (Math.round(b / 10) * 10);
      const ds = [ans * 10, Math.round(ans / 10), ans * 100].filter(x => x !== ans);
      return this._choice(`估算：${a} × ${b} 的积大约是？`, '乘法估算', ans, ds.slice(0, 3), '', '整数乘法·估算');
    }
    // pattern：有趣的算式找规律
    const pats = [
      ['11 × 11 = 121，111 × 111 = 12321', '1111 × 1111', 1111 * 1111],
      ['9 × 9 = 81，99 × 99 = 9801', '999 × 999', 999 * 999],
      ['142857 × 1 = 142857，142857 × 2 = 285714', '142857 × 3', 142857 * 3],
      ['1 × 9 + 2 = 11，12 × 9 + 3 = 111', '123 × 9 + 4', 123 * 9 + 4],
    ];
    const pa = this._rand(pats);
    return this._input(`找规律：${pa[0]}，那么 ${pa[1]} = ?`, '找规律', pa[2], '', '整数乘法·找规律');
  },

  // ==================== 四年级上册：运用数量关系解决问题 ====================
  _genQuantity() {
    const t = this._rand(['totalPrice', 'price', 'count', 'distance', 'speed', 'time', 'meet', 'sumPart']);
    const items = [['笔记本', '本'], ['钢笔', '支'], ['故事书', '本'], ['铅笔', '支'], ['面包', '个'], ['苹果', '个']];

    if (t === 'totalPrice') { // 求总价
      const it = this._rand(items), p = this._ri(3, 15), n = this._ri(2, 9);
      return this._input(`每${it[1]}${it[0]} ${p} 元，买 ${n} ${it[1]}一共需要多少元？`, '单价·数量·总价', p * n, '', '数量关系·单价数量总价');
    }
    if (t === 'price') { // 求单价
      const it = this._rand(items), p = this._ri(3, 15), n = this._ri(2, 9);
      return this._input(`买 ${n} ${it[1]}${it[0]}一共用了 ${p * n} 元，每${it[1]}多少元？`, '单价·数量·总价', p, '', '数量关系·单价数量总价');
    }
    if (t === 'count') { // 求数量
      const it = this._rand(items), p = this._ri(3, 15), n = this._ri(2, 9);
      return this._input(`用 ${p * n} 元买${it[0]}，每${it[1]} ${p} 元，可以买多少${it[1]}？`, '单价·数量·总价', n, '', '数量关系·单价数量总价');
    }
    const vh = this._rand(['汽车', '火车', '客车']);
    if (t === 'distance') { // 求路程
      const v = this._ri(40, 120), h = this._ri(2, 8);
      return this._input(`一辆${vh}每小时行驶 ${v} 千米，${h} 小时行驶多少千米？`, '速度·时间·路程', v * h, '', '数量关系·速度时间路程');
    }
    if (t === 'speed') { // 求速度
      const v = this._ri(40, 120), h = this._ri(2, 8);
      return this._input(`一辆${vh} ${h} 小时行驶了 ${v * h} 千米，它的速度是每小时多少千米？`, '速度·时间·路程', v, '', '数量关系·速度时间路程');
    }
    if (t === 'time') { // 求时间
      const v = this._ri(40, 120), h = this._ri(2, 8);
      return this._input(`一辆${vh}每小时行驶 ${v} 千米，行驶 ${v * h} 千米需要多少小时？`, '速度·时间·路程', h, '', '数量关系·速度时间路程');
    }
    if (t === 'meet') { // 相遇问题
      const v1 = this._ri(40, 80), v2 = this._ri(40, 80), h = this._ri(2, 6);
      return this._input(`甲、乙两车从两地同时出发相向而行，甲车每小时行 ${v1} 千米，乙车每小时行 ${v2} 千米，${h} 小时后相遇，两地相距多少千米？`, '相遇问题', (v1 + v2) * h, '', '数量关系·相遇问题');
    }
    // sumPart：总量与分量
    if (Math.random() < 0.5) {
      const total = this._ri(80, 300), a = this._ri(10, Math.floor((total - 10) / 2)), b = this._ri(10, total - 10 - a);
      return this._input(`水果店有 ${total} 千克苹果，上午卖出 ${a} 千克，下午卖出 ${b} 千克，还剩多少千克？`, '总量与分量', total - a - b, '', '数量关系·总量与分量');
    }
    const a = this._ri(12, 60), b = this._ri(5, 40);
    return this._input(`第一小组摘了 ${a} 个桃子，第二小组比第一小组多摘 ${b} 个，两个小组一共摘了多少个？`, '总量与分量', a + (a + b), '', '数量关系·总量与分量');
  },

  // 生成一道题
  gen(subject, grade) {
    const s = subject || this.config.subject;
    const g = grade || this.config.grade;
    if (s === 'pinyin') return this._genPinyin(g);
    if (s === 'english') return this._genEnglish(g);
    return this._genMath(g);
  },

  // 输入题 → 选择题（对战模式 / 触屏场景使用）
  toChoice(q) {
    if (!q.input) return q;
    const ans = String(q.answer);
    let ds = [];
    const num = parseFloat(ans);
    if (!isNaN(num)) { // 数学答案 → 数值干扰项
      while (ds.length < 3) {
        const d = num + this._ri(-10, 10);
        if (d !== num && d >= 0 && !ds.includes(d)) ds.push(d);
      }
    } else { // 英语拼写 → 其他单词干扰项
      const pool = BANKS.english.map(w => w.en).filter(e => e !== ans.toLowerCase());
      ds = this._shuffle(pool).slice(0, 3);
    }
    return Object.assign({}, q, { input: false, options: this._shuffle([ans].concat(ds.map(String))) });
  },

  // 对战模式：双方各一道（触屏友好，选择题化）
  genPair(subject, grade) {
    const s = subject || this.config.subject;
    const g = grade || this.config.grade;
    return [this.toChoice(this.gen(s, g)), this.toChoice(this.gen(s, g))];
  },

  // ---------- 自定义题库导入 ----------
  _loadCustom() {
    // 先同步读取旧版 localStorage 缓存，保证题库立即可用
    try {
      const raw = SafeStore.get('pvzEduCustomBanks');
      if (raw) this.custom = Object.assign(this.custom, JSON.parse(raw));
    } catch (e) { console.warn('自定义题库读取失败', e); }
    // 再异步从 IndexedDB 读取，并迁移旧版 localStorage 数据
    this.ready = LocalDB.ready.then(() => this._loadCustomFromDB());
    return this.ready;
  },
  async _loadCustomFromDB() {
    try {
      let data = await LocalDB.getKV('customBanks');
      if (!data) {
        const raw = SafeStore.get('pvzEduCustomBanks');
        if (raw) {
          data = JSON.parse(raw);
          await LocalDB.setKV('customBanks', data);
        }
      }
      if (data) {
        this.custom = Object.assign({ pinyinChars: [], englishWords: [], mathQuestions: [] }, data);
      }
    } catch (e) { console.warn('自定义题库(IndexedDB)读取失败', e); }
  },
  saveCustom() {
    const data = JSON.parse(JSON.stringify(this.custom));
    SafeStore.set('pvzEduCustomBanks', JSON.stringify(data)); // 兼容旧版/降级备份
    LocalDB.setKV('customBanks', data).catch(e => console.warn('自定义题库写入失败', e));
  },
  importBank(subject, data) {
    let added = 0;
    if (subject === 'pinyin') {
      if (!Array.isArray(data)) throw new Error('拼音题库应为数组，元素格式 {h:汉字, p:拼音}');
      data.forEach(it => {
        if (it && it.h && it.p) { this.custom.pinyinChars.push({ h: String(it.h), p: String(it.p) }); added++; }
      });
    } else if (subject === 'english') {
      if (!Array.isArray(data)) throw new Error('英语题库应为数组，元素格式 {en:英文, zh:中文, grade:年级}');
      data.forEach(it => {
        if (it && it.en && it.zh) { this.custom.englishWords.push({ en: String(it.en).trim().toLowerCase(), zh: String(it.zh), grade: +it.grade || 3 }); added++; }
      });
    } else if (subject === 'math') {
      if (!Array.isArray(data)) throw new Error('数学题库应为数组，元素格式 {q:题目, a:答案, kp:知识点}');
      data.forEach(it => {
        if (it && it.q && it.a !== undefined) { this.custom.mathQuestions.push({ q: String(it.q), a: String(it.a), kp: it.kp || '自定义' }); added++; }
      });
    } else throw new Error('科目必须是 pinyin / english / math');
    this.saveCustom();
    return added;
  },
  clearCustom(subject) {
    if (subject === 'pinyin') this.custom.pinyinChars = [];
    if (subject === 'english') this.custom.englishWords = [];
    if (subject === 'math') this.custom.mathQuestions = [];
    this.saveCustom();
  },
  customCount() {
    return { pinyin: this.custom.pinyinChars.length, english: this.custom.englishWords.length, math: this.custom.mathQuestions.length };
  },
};

QuestionEngine._loadCustom();

// ---------- 学习数据统计（IndexedDB 本地累计，自动降级 localStorage/内存） ----------
const StatStore = {
  KEY: 'pvzEduStats',
  _list: [],
  _ready: null,
  _initialized: false,

  init() {
    if (this._initialized) return this._ready;
    this._initialized = true;
    this._ready = (async () => {
      await LocalDB.ready;
      let list = [];
      try { list = await LocalDB.loadStats(); } catch (e) { list = []; }
      // 迁移旧版 localStorage 统计数据（仅当使用 IndexedDB 且 IDB 为空时）
      if (LocalDB.usingIDB() && (!list || !list.length)) {
        try {
          const raw = SafeStore.get(this.KEY);
          const legacy = raw ? (JSON.parse(raw) || []) : [];
          if (legacy.length) {
            for (const r of legacy) await LocalDB.addStat(r);
            SafeStore.remove(this.KEY);
            list = legacy;
          }
        } catch (e) { console.warn('旧版统计数据迁移失败', e); }
      }
      // 加载期间若已有新记录，合并到后面
      this._list = (Array.isArray(list) ? list : []).concat(this._list);
      if (this._list.length > 5000) this._list = this._list.slice(-5000);
      return this;
    })();
    return this._ready;
  },
  whenReady() { return this._ready || this.init(); },

  record(q, correct, seconds, mode) {
    try {
      const r = {
        kp: q.kp || '未分类',
        subject: QuestionEngine.config.subject,
        grade: QuestionEngine.config.grade,
        correct: !!correct,
        t: Math.round((seconds || 0) * 10) / 10,
        time: Date.now(),
        mode: mode || 'solo',
        text: (q.text || '').slice(0, 60),
      };
      this._list.push(r);
      if (this._list.length > 5000) this._list = this._list.slice(-5000);
      LocalDB.addStat(r).catch(e => console.warn('统计写入失败（不影响游戏）', e));
    } catch (e) { console.warn('统计记录失败（不影响游戏）', e); }
  },

  all() { return this._list; },

  _calc(arr) {
    const total = arr.length;
    const right = arr.filter(r => r.correct).length;
    const timeSum = arr.reduce((s, r) => s + (+r.t || 0), 0);
    return {
      total, right,
      acc: total ? Math.round(right / total * 100) : 0,
      avgT: total ? Math.round(timeSum / total * 10) / 10 : 0,
    };
  },

  report() {
    const all = this._list;
    const overall = this._calc(all);

    // 知识点维度
    const byKp = {};
    all.forEach(r => { const k = r.kp || '未分类'; (byKp[k] = byKp[k] || []).push(r); });
    const kps = Object.entries(byKp)
      .map(([kp, arr]) => Object.assign({ kp }, this._calc(arr)))
      .sort((a, b) => a.acc - b.acc || b.total - a.total);
    const weak = kps.filter(x => x.total >= 3 && x.acc < 70).slice(0, 6);

    // 科目 / 模式 / 年级维度
    const bySubject = {};
    ['pinyin', 'english', 'math'].forEach(s => {
      bySubject[s] = this._calc(all.filter(r => r.subject === s));
    });
    const byMode = {
      solo: this._calc(all.filter(r => r.mode !== 'battle')),
      battle: this._calc(all.filter(r => r.mode === 'battle')),
    };
    const byGradeMap = {};
    all.forEach(r => { if (r.grade) (byGradeMap[r.grade] = byGradeMap[r.grade] || []).push(r); });
    const grades = Object.keys(byGradeMap)
      .map(g => Object.assign({ grade: +g }, this._calc(byGradeMap[g])))
      .sort((a, b) => a.grade - b.grade);

    // 日期维度：今天 + 近 7 天
    const dayKey = ts => {
      const d = new Date(ts);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const now = new Date();
    const todayKey = dayKey(Date.now());
    const today = this._calc(all.filter(r => dayKey(r.time) === todayKey));
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = dayKey(d.getTime());
      const c = this._calc(all.filter(r => dayKey(r.time) === key));
      days.push({ key, label: (d.getMonth() + 1) + '/' + d.getDate(), total: c.total, acc: c.acc });
    }

    // 连续学习天数（今天尚未答题时不打断连续）
    let streakDays = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const has = all.some(r => dayKey(r.time) === dayKey(d.getTime()));
      if (has) streakDays++;
      else if (i === 0) continue;
      else break;
    }

    return Object.assign({}, overall, {
      today, days, bySubject, byMode, grades, kps, weak, streakDays,
      recent: all.slice(-30).reverse(),
      storage: LocalDB.usingIDB() ? 'IndexedDB' : 'localStorage',
    });
  },

  async clear() {
    this._list = [];
    try { SafeStore.remove(this.KEY); } catch (e) {}
    try { await LocalDB.clearStats(); } catch (e) { console.warn('清空统计数据失败', e); }
  },
};
StatStore.init();
