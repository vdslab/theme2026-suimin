import { flavorNodeName } from "./flavorJapanese.js";

// Editorial line breaks, keyed by the displayed Japanese name, stay fixed
// across viewport sizes. Full names and paths elsewhere stay on one line.
const labelLines = {
  ブラックベリー: ["ブラック", "ベリー"],
  ブルーベリー: ["ブルー", "ベリー"],
  カカオニブ: ["カカオ", "ニブ"],
  ダークチョコレート: ["ダーク", "チョコレート"],
  ドライフルーツ: ["ドライ", "フルーツ"],
  アールグレイ: ["アール", "グレイ"],
  グラハムクラッカー: ["グラハム", "クラッカー"],
  グレープフルーツ: ["グレープ", "フルーツ"],
  ヘーゼルナッツ: ["ヘーゼル", "ナッツ"],
  メープルシロップ: ["メープル", "シロップ"],
  ミルクチョコレート: ["ミルク", "チョコレート"],
  "ナッツ・ココア": ["ナッツ・", "ココア"],
  オレンジの花: ["オレンジ", "の花"],
  その他の果実: ["その他の", "果実"],
  パッションフルーツ: ["パッション", "フルーツ"],
  ピーカンナッツ: ["ピーカン", "ナッツ"],
  トロピカルフルーツ: ["トロピカル", "フルーツ"],
  "香辛料・紅茶": ["香辛料・", "紅茶"],
  "砂糖・カラメル": ["砂糖・", "カラメル"],
};

export function sunburstLabelLines(path) {
  const name = flavorNodeName(path);
  return labelLines[name] || [name];
}
