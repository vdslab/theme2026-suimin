/**
 * pickcup 評価アンケートを Google フォームに作るスクリプト
 *
 * 使い方
 *   1. フォームの編集画面の「︙」→「スクリプト エディタ」を開き、このファイルの中身を全部貼る
 *   2. まず buildTestForm を実行する（新しいフォームを別に作るので、本番のフォームは変わらない）
 *      → 実行ログに出る URL を開いて、流れ・分岐・文言を確かめる
 *   3. 下の QUIZ の問題と正解を確かめる（2026.12 のデータで計算済み。データを差し替えたら確かめ直す）
 *   4. buildIntoForm を実行すると、本番のフォーム（FORM_ID）の末尾に質問を足す
 *      - 今ある質問は消さない（今の質問とは重ならないことを 2026-12-11 に確認済み）
 *      - TODO が残っていると止まる
 *
 * 構成（esa #9473「卒業演習レポート 目次と論点メモ」3章）
 *   ① はじめに → ② 使う前に → ③ pickcup を触って答える
 *   → ④ 早見表の比較（生まれ月の奇数・偶数で A／B に分岐し、表を見る順番を入れ替える）
 *   → ⑤ 使った後に → ⑥ 最後に（SUS・自由記述）
 */

// 本番のフォーム「卒業制作 評価アンケート」
const FORM_ID = '1ENIOt0I-jUt0Vg8jU40ItcgDqRrTcvDl9dAlc1-V5EA';

// true にすると、③④の正解をフォームに登録して自動採点する（回答者に点数を見せるかはフォームの設定で決める）
const USE_QUIZ = false;

const URL_PICKCUP = 'https://suimin.netlify.app/';
const URL_MATRIX_PLAIN = 'https://suimin.netlify.app/#matrix-plain';
const URL_MATRIX_PROPOSED = 'https://suimin.netlify.app/#matrix';

/**
 * ③④の問題。correct は正解の選択肢（choices の中の文字列）。
 * 正解は 2026.12 の公開データ（https://suimin.netlify.app の flavor_beans）を、アプリの src/lib の計算
 * （buildMatrix・shareBy・adviceFor）でそのまま計算して確かめた（2026-12-11）。データを差し替えたら確かめ直す。
 *   「はっきり多い／少ない」＝アプリと同じ判定：その産地の割合の95%区間（Wilson）の下限が全体の平均より上／上限が平均より下
 *   「似ている産地」＝早見表の並べ替えと同じ距離（各味の平滑化した log 倍率の相関距離）で一番近い産地
 */
const QUIZ = {
  // ③ pickcup（トップページ）で答える問題
  explore: [
    {
      // 味の性格が origin（flavorCharacter.json）。詳細の一言は「まずエチオピア（10袋中0.8袋）」
      title: 'ブルーベリーの味は、産地と焙煎度のどちらで選ぶとよい味ですか。',
      choices: ['産地', '焙煎度', 'どちらでも同じくらい', '分からない'],
      correct: '産地',
    },
    {
      // 味の性格が roast。詳細の一言は「まず深煎り（10袋中7.4袋）」
      title: 'チョコレートの味が書かれた豆が欲しいとき、まずどれを選ぶとよいですか。',
      choices: ['浅煎り', '中煎り', '深煎り', '分からない'],
      correct: '深煎り',
    },
    {
      // 早見表は「まとめて（中分類）」が初期表示。ケニアで平均よりはっきり多いのは 柑橘類1.5倍・ベリー1.3倍・花1.3倍。
      // ナッツ0.4倍・ココア0.4倍・はちみつ0.7倍
      title: '「味 × 産地の早見表」で、ケニアの豆に平均より多く書かれている味はどれですか。',
      choices: ['柑橘類', 'ナッツ', 'ココア', 'はちみつ'],
      correct: '柑橘類',
    },
  ],
  // ④ 早見表の比較。set1 は1つ目に見る表、set2 は2つ目に見る表で解く（A／B で表の種類が入れ替わる）
  // 各セットに「件数が少ないマスにだまされやすい問題（VSUP が効く）」と「似ている産地を答える問題（並べ替えが効く）」を1問ずつ
  set1: [
    {
      // はちみつ：はっきり少ないのはブラジルだけ（0.7倍、30/413）。
      // パプアニューギニア0.3倍（1/51、とても不確か）・ウガンダ0.4倍（2/74、不確か）は、普通の表ではブラジルより濃い青に見えるが、件数が少なくはっきりしない
      title: 'はちみつの味が書かれた豆が、平均よりはっきり少ないと言える産地はどれですか。豆の件数も考えて答えてください。',
      choices: ['ブラジル', 'パプアニューギニア', 'ウガンダ', '分からない'],
      correct: 'ブラジル',
    },
    {
      // パナマに一番近いのはエクアドル（距離0.19）。ルワンダ0.65、コスタリカ1.06、ブラジル1.87。
      // 並べ替えた表ではパナマとエクアドルが隣り合う。普通の表（豆の多い順）では離れている
      title: 'パナマと、味の出方（どの味が多く、どの味が少ないか）が一番似ている産地はどこですか。',
      choices: ['エクアドル', 'ルワンダ', 'コスタリカ', 'ブラジル'],
      correct: 'エクアドル',
    },
  ],
  set2: [
    {
      // 花：コスタリカは0.6倍（はっきり少ない、L0）。パプアニューギニア0.4倍（3/51、不確か）は普通の表ではより濃い青に見えるがはっきりしない。
      // ブルンジ0.8倍もはっきりしない
      title: '花の味が書かれた豆が、平均よりはっきり少ないと言える産地はどれですか。豆の件数も考えて答えてください。',
      choices: ['コスタリカ', 'パプアニューギニア', 'ブルンジ', '分からない'],
      correct: 'コスタリカ',
    },
    {
      // ルワンダに一番近いのはブルンジ（距離0.27）。コスタリカ0.84、ペルー1.24、グアテマラ1.35。
      // 並べ替えた表では隣り合う
      title: 'ルワンダと、味の出方（どの味が多く、どの味が少ないか）が一番似ている産地はどこですか。',
      choices: ['ブルンジ', 'コスタリカ', 'ペルー', 'グアテマラ'],
      correct: 'ブルンジ',
    },
  ],
};

const SUS_ITEMS = [
  'このサイトをたびたび使いたいと思う',
  'このサイトは必要以上に複雑だと思う',
  'このサイトは使いやすいと思う',
  'このサイトを使うには、詳しい人の助けが必要だと思う',
  'このサイトのいろいろな機能はよくまとまっていると思う',
  'このサイトには一貫性のないところが多いと思う',
  'たいていの人は、このサイトの使い方をすぐ覚えると思う',
  'このサイトはとても扱いにくいと思う',
  'このサイトを使いこなせる自信がある',
  'このサイトを使い始める前に、多くのことを覚える必要があった',
];

/** 確認用：新しいフォームを作って、そこに全部入れる（本番は変わらない） */
function buildTestForm() {
  const form = FormApp.create('【確認用】pickcup 評価アンケート');
  form.setDescription(
    'コーヒー豆の味と産地・焙煎度の関係を見るサイト「pickcup」の評価にご協力ください。所要時間は10〜15分です。\n' +
    'パソコンでの回答をおすすめします（サイトをフォームと並べて開くため）。',
  );
  build_(form);
  Logger.log('確認用フォーム（編集）: ' + form.getEditUrl());
  Logger.log('確認用フォーム（回答）: ' + form.getPublishedUrl());
}

/** 本番：FORM_ID のフォームの末尾に足す */
function buildIntoForm() {
  if (JSON.stringify(QUIZ).indexOf('TODO') !== -1) {
    throw new Error('QUIZ に TODO が残っています。問題と正解を書き換えてから実行してください。');
  }
  const form = FormApp.openById(FORM_ID);
  const before = form.getItems().length;
  // 今ある質問のあとに続けるときは、新しいページから始める
  if (before > 0) form.addPageBreakItem().setTitle('pickcup 評価アンケート');
  build_(form);
  Logger.log('質問を足しました（元の項目数 ' + before + ' → ' + form.getItems().length + '）: ' + form.getEditUrl());
}

function build_(form) {
  // フォームのタイトル・説明は変えない（本番のフォームの設定を残すため）
  form.setProgressBar(true);
  if (USE_QUIZ) form.setIsQuiz(true);

  // ① はじめに
  form.addSectionHeaderItem()
    .setTitle('① はじめに')
    .setHelpText(
      'この回答は、日本大学文理学部情報科学科 尾上研究室の卒業演習の評価にだけ使います。' +
      'お名前やメールアドレスは集めません。回答は途中でやめてもかまいません。',
    );
  form.addMultipleChoiceItem()
    .setTitle('上の説明に同意して、回答に進みますか。')
    .setChoiceValues(['同意して進む'])
    .setRequired(true);
  choice_(form, 'コーヒーをどのくらい飲みますか。', ['ほぼ毎日', '週に数回', '月に数回', 'ほとんど飲まない']);
  choice_(form, 'コーヒー豆や粉を自分で買いますか。', ['月に1回以上', 'ときどき', '買ったことはあるがほとんど買わない', '買ったことがない']);
  choice_(form, '豆を選ぶとき、産地や焙煎度を気にしますか。', ['とても気にする', '少し気にする', 'あまり気にしない', '気にしない・豆を選んだことがない']);

  // ② 使う前に
  form.addPageBreakItem()
    .setTitle('② サイトを開く前に')
    .setHelpText('まだサイトは開かないでください。正解はないので、思ったとおりに書いてください。');
  text_(form, '好きなコーヒーの味を、自分の言葉で書いてください。', '「すっきり」「なんとなく甘い」「分からない」なども歓迎です。');
  text_(form, '好きな、または気になるコーヒーの産地（国）はありますか。それはどんな味だと思いますか。', '「特にない」「分からない」でもかまいません。');

  // ③ pickcup を触って答える
  form.addPageBreakItem()
    .setTitle('③ サイトを使って答える')
    .setHelpText(
      '次のサイトを別のタブで開いてください：' + URL_PICKCUP + '\n' +
      'まず1〜2分、自由に触ってみてください。そのあと、サイトを見ながら次の問題に答えてください。',
    );
  QUIZ.explore.forEach((q) => quiz_(form, q));

  // ④ 早見表の比較：分岐
  // 並び：分岐 → A1 → A2 → B1 → B2 → まとめ
  //   奇数月（A）：1つ目＝普通の表（#matrix-plain）、2つ目＝提案の表（#matrix）
  //   偶数月（B）：1つ目＝提案の表、2つ目＝普通の表
  //   問題は順番に固定（1つ目の表で set1、2つ目の表で set2）。集計では分岐の回答で表の種類に読み替える
  form.addPageBreakItem()
    .setTitle('④ 表の読みやすさ')
    .setHelpText('2つの表を順番に見て、問題に答えてもらいます。表の見せ方だけが違います。');
  const branch = form.addMultipleChoiceItem()
    .setTitle('あなたの生まれた月は、奇数月と偶数月のどちらですか。')
    .setHelpText('表を見る順番を分けるためだけに使います。')
    .setRequired(true);

  const a1 = tablePage_(form, '④-1 1つ目の表', URL_MATRIX_PLAIN, QUIZ.set1);
  const a2 = tablePage_(form, '④-2 2つ目の表', URL_MATRIX_PROPOSED, QUIZ.set2);
  const b1 = tablePage_(form, '④-1 1つ目の表', URL_MATRIX_PROPOSED, QUIZ.set1);
  const b2 = tablePage_(form, '④-2 2つ目の表', URL_MATRIX_PLAIN, QUIZ.set2);

  const pageCompare = form.addPageBreakItem().setTitle('④-3 2つの表をくらべて');
  choice_(form, 'どちらの表が読みやすかったですか。', ['1つ目の表', '2つ目の表', '同じくらい']);
  text_(form, 'そう思った理由を教えてください。', '', false);

  // 分岐：奇数月 → A（普通 → 提案）、偶数月 → B（提案 → 普通）
  branch.setChoices([branch.createChoice('奇数月', a1), branch.createChoice('偶数月', b1)]);
  // setGoToPage は「このページ区切りの直前のページを終えたら、どこへ行くか」を決める。
  // b1 の直前のページは A2 なので、A2 を終えたら B を飛ばしてまとめへ行く。B2 はそのまま次がまとめ
  b1.setGoToPage(pageCompare);

  // ⑤ 使った後に
  form.addPageBreakItem()
    .setTitle('⑤ サイトを使ってみて')
    .setHelpText('サイトを見ながら答えてかまいません。② と似た質問ですが、もう一度答えてください。');
  text_(form, 'あなたの好きな味は、サイトの言葉でいうとどの味に近いですか。', '「果実の風味 > ベリー」のように、分かる範囲で書いてください。');
  text_(form, '好きな（気になる）産地の豆には、どんな味が多いと分かりましたか。', '産地が特にない場合は、サイトで気になった産地について書いてください。');
  text_(form, '次にコーヒー豆を買うなら、どの産地・焙煎度を選びますか。理由も書いてください。', '「決められない」でもかまいません。その場合も理由を書いてください。');
  form.addScaleItem()
    .setTitle('このサイトは、自分の好みのコーヒーを説明するのに役立った。')
    .setBounds(1, 5)
    .setLabels('まったくそう思わない', 'とてもそう思う')
    .setRequired(true);

  // ⑥ 最後に
  form.addPageBreakItem().setTitle('⑥ 最後に');
  form.addGridItem()
    .setTitle('サイトの使いやすさについて、それぞれどのくらい当てはまりますか。')
    .setHelpText('1：まったくそう思わない　〜　5：とてもそう思う')
    .setRows(SUS_ITEMS)
    .setColumns(['1', '2', '3', '4', '5'])
    .setRequired(true);
  text_(form, '分かりにくかったところ、使いにくかったところを教えてください。', '', false);
  text_(form, 'よかったところ、その他の感想があれば教えてください。', '', false);

  form.setConfirmationMessage('ご協力ありがとうございました。');
}

/** 表を1つ見て2問答えるページ。返り値はページの先頭のページ区切り */
function tablePage_(form, title, url, questions) {
  const page = form.addPageBreakItem()
    .setTitle(title)
    .setHelpText('次の表を別のタブで開いて、表を見ながら答えてください：' + url + '\nマスにカーソルを合わせると、表の下に詳しい値が出ます。');
  questions.forEach((q) => quiz_(form, q));
  form.addScaleItem()
    .setTitle('この表で答えるのは大変でしたか。')
    .setBounds(1, 5)
    .setLabels('とても簡単', 'とても大変')
    .setRequired(true);
  return page;
}

function choice_(form, title, values) {
  return form.addMultipleChoiceItem().setTitle(title).setChoiceValues(values).setRequired(true);
}

function text_(form, title, help, required) {
  const item = form.addParagraphTextItem().setTitle(title).setRequired(required !== false);
  if (help) item.setHelpText(help);
  return item;
}

function quiz_(form, q) {
  const item = form.addMultipleChoiceItem().setTitle(q.title).setRequired(true);
  if (USE_QUIZ) {
    item.setChoices(q.choices.map((c) => item.createChoice(c, c === q.correct))).setPoints(1);
  } else {
    item.setChoiceValues(q.choices);
  }
  return item;
}
