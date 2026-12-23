import type {
  CluePosition,
  Difficulty,
  HintAction,
  HintReason,
  Line,
} from "../engine/types";
import type { Dictionary } from "./en";

/** A cell, by its row and column, counted from 1. */
function cell(row: number, col: number): string {
  return `${row + 1}行${col + 1}列`;
}

function cells(cells: readonly [number, number][], between = "・"): string {
  return cells.map(([row, col]) => cell(row, col)).join(between);
}

function line(line: Line): string {
  return "row" in line ? `${line.row + 1}行目` : `${line.col + 1}列目`;
}

function lines(lines: readonly Line[]): string {
  return lines.map(line).join("・");
}

function clue(clue: CluePosition): string {
  if ("top" in clue) return `${clue.top + 1}列目の上の数字`;
  if ("bottom" in clue) return `${clue.bottom + 1}列目の下の数字`;
  if ("left" in clue) return `${clue.left + 1}行目の左の数字`;
  return `${clue.right + 1}行目の右の数字`;
}

/**
 * What a step does to the board. A cell that loses several candidates is named
 * once, since the name of a cell is longer than in English.
 */
function actions(actions: readonly HintAction[]): string {
  const groups: HintAction[][] = [];
  for (const action of actions) {
    const group = groups.at(-1);
    if (
      group?.[0].kind === action.kind &&
      group[0].row === action.row &&
      group[0].col === action.col
    ) {
      group.push(action);
    } else {
      groups.push([action]);
    }
  }
  return groups
    .map((group) => {
      const [{ kind, row, col }] = group;
      const values = group.map(({ value }) => value).join("・");
      return kind === "place"
        ? `${cell(row, col)}に${values}を入れる`
        : `${cell(row, col)}の候補から${values}を消す`;
    })
    .join("、");
}

/** Why the solver took a step, in plain language. */
function reason(reason: HintReason): string {
  switch (reason.kind) {
    case "single-candidate":
      return `${cell(reason.row, reason.col)}は、候補が1つしか残っていません。`;
    case "unique-in-line":
      return `${line(reason.line)}で${reason.value}が入るマスは1つだけです。`;
    case "set-in-line":
      return `${line(reason.line)}の${reason.values.join("・")}は、${cells(reason.cells)}に入ると決まっています。`;
    case "fish-pattern": {
      const covers = "row" in reason.cover_lines[0] ? "行" : "列";
      return `${lines(reason.base_lines)}で${reason.value}が入る場所は、${lines(reason.cover_lines)}だけです。だから、その${covers}のほかのマスに${reason.value}は入りません。`;
    }
    case "permutation-elimination":
      return `${clue(reason.clue)}に合う並びを考えると、この候補はどれにも出てきません。`;
    case "dual-clue-permutation-elimination": {
      const ends = "row" in reason.line ? "左と右" : "上と下";
      return `${line(reason.line)}の${ends}の数字の両方に合う並びを考えると、この候補はどれにも出てきません。`;
    }
    case "xy-chain-elimination":
      return `${cells(reason.chain, "→")}とたどると、両端のどちらかに必ず${reason.eliminated_value}が入ります。だから、両端のどちらとも同じ行か列にあるマスに${reason.eliminated_value}は入りません。`;
    case "als-xz-elimination":
      return `「${cells(reason.als_a)}」と「${cells(reason.als_b)}」の2組は、${reason.rcc_value}でつながっています。どちらかの組に必ず${reason.eliminated_value}が入るので、両方の組と同じ行か列にあるマスに${reason.eliminated_value}は入りません。`;
    case "forcing-chain-elimination":
      return `${cell(...reason.assumed_cell)}を${reason.assumed_value}と仮定すると矛盾するので、${reason.assumed_value}は入りません。`;
    case "initial-clue-constraint":
      return `${clue(reason.clue)}から、この候補は最初から消せます。`;
    case "visibility-forcing":
      return `${clue(reason.clue)}に合わせるには、いちばん高いビルより手前のビルがすべて見えなければなりません。`;
  }
}

const difficulties: Record<Difficulty, string> = {
  easy: "簡単",
  medium: "普通",
  hard: "難しい",
  expert: "超級",
  master: "達人級",
};

/**
 * Every text the player shows, in Japanese: です・ます in sentences, short and
 * plain words on buttons, and half-width digits and letters with no space
 * beside them. The numbers outside the grid are 外の数字, never ヒント, which
 * is only what Hint gives.
 */
export const ja: Dictionary = {
  title: "Skyscrapers",
  difficulties,
  howToPlay: "遊び方",
  newPuzzle: "新しい問題",
  completed: "クリア！",
  close: "閉じる",
  cancel: "キャンセル",

  controls: {
    clearMemo: "メモを消す",
    fillMemo: "メモを埋める",
    highlight: "ハイライト",
    highlightNumber: "ハイライトする数字を選ぶ",
    highlighting: (value) => `${value}をハイライト中。ほかの数字に変える`,
    clearHighlight: "ハイライトをやめる",
    undo: "元に戻す",
    reset: "リセット",
    check: "チェック",
    hint: "ヒント",
    used: (times) => `${times}回使いました`,
    resetTitle: "リセットしますか？",
    resetMessage: "入力した数字とメモがすべて消えます。元に戻せません。",
  },

  hint: {
    techniques: {
      "naked-singles": "候補が1つ",
      "hidden-singles": "入る場所が1つ",
      "clue-pruning": "外の数字による絞り込み",
      "visibility-analysis": "見え方の分析",
      "naked-sets": "予約",
      "x-wing": "X-Wing",
      "xy-chain": "XYチェーン",
      "als-xz": "ALS-XZ",
      "prefix-permutation": "手前までの並び",
      "simple-permutation": "並びが数通り",
      "permutation-enumeration": "並びの書き出し",
      "dual-clue-permutation": "両側からの書き出し",
      "simple-forcing-chain": "仮定",
      "full-forcing-chain": "仮定（深読み）",
    },
    descriptions: {
      "naked-singles": "マスに入る候補が、1つだけ残っています。",
      "hidden-singles":
        "行や列の中で、その数字が入るマスが1つだけ残っています。",
      "clue-pruning":
        "外の数字だけを見て、見えるビルの数が合わなくなる候補を消します。",
      "visibility-analysis":
        "いちばん高いビルより手前のビルがすべて見えるときは、手前から順に高くなっていきます。",
      "naked-sets":
        "行や列のいくつかのマスに、候補がマスの数と同じだけしかないとき、その数字はそれらのマスに入ります。ほかのマスには入りません。",
      "x-wing":
        "いくつかの行で、ある数字の入る場所が、行の数と同じだけの列に限られているとき、その列のほかのマスには入りません。行と列を入れ替えても同じです。",
      "xy-chain":
        "候補が2つのマスを順にたどると、両端のどちらかに必ず同じ数字が入ります。両端のどちらとも同じ行か列にあるマスには、その数字は入りません。",
      "als-xz":
        "候補がマスの数より1つだけ多い組を、2つ使います。つなぎの数字は両方の組には入れないので、もう1つの共通の数字が、必ずどちらかの組に入ります。",
      "prefix-permutation":
        "外の数字の側から見て、このマスまでに見えるビルの数は、ここまでの並びだけで決まります。どう並べても外の数字に合わなくなる候補は消せます。",
      "simple-permutation":
        "外の数字に合う並びが、数通りしかありません。どの並びにも出てこない候補は消せます。",
      "permutation-enumeration":
        "外の数字に合う並びをすべて書き出します。どの並びにも出てこない候補は消せます。",
      "dual-clue-permutation":
        "行や列の両側の数字に合う並びをすべて書き出します。どの並びにも出てこない候補は消せます。",
      "simple-forcing-chain":
        "マスに数字を仮に入れて進めると、すぐに矛盾します。だから、その数字は入りません。",
      "full-forcing-chain":
        "マスに数字を仮に入れて先までたどると、どこかで矛盾します。だから、その数字は入りません。",
    },
    cell,
    actions,
    reason,
    candidates: "残っているはずの候補",
    confirmed: (value) => `確定：${value}`,
    noMarks: "（メモなし）",
    autoFilled: "ヒントを出すために、メモを自動で埋めました。",
    apply: "反映",

    mistakes: "先に、間違っている数字を直してください。",
    none: "この盤面に出せるヒントはありません。",
    failed: (message) => `ヒントを出せませんでした（${message}）。`,
    autoFilledWithout: "ヒントを求めたときに、メモを自動で埋めました。",
  },

  generate: {
    heading: "問題を作る",
    size: "サイズ",
    sizeName: (n) => `${n}×${n}`,
    seed: "シード",
    randomSeed: "ランダム",
    difficulty: "難易度",
    anyDifficulty: "指定なし",
    submit: "問題を作る",
    generating: "作成中…",
    failed: (message) => `問題を作れませんでした（${message}）。`,
    notFound: (difficulty, n, attempts) =>
      `${n}×${n}の「${difficulties[difficulty]}」の問題は、${attempts === null ? "何度か" : `${attempts}回`}試しても見つかりませんでした。シード、サイズ、難易度のどれかを変えてみてください。`,
    seedOf: (seed) => `シード：${seed}`,
    lastSeed: (seed) => `前回のシード：${seed}`,
  },

  rules: {
    goal: "マスの埋め方",
    goalText: (
      <>
        どの行と列にも、1から<em>n</em>
        までの数字が1つずつ入るように、マスを埋めます（<em>n</em>
        は盤面の1辺のマスの数）。行は横の並び、列は縦の並びです。
      </>
    ),
    clues: "外の数字",
    cluesText: (
      <>
        マスの数字は、その高さのビルを表します。盤面の外の数字は、そこから行や列を見たときに
        <strong>見える</strong>
        ビルの数です。高いビルの後ろにある低いビルは、隠れて見えません。
      </>
    ),
    example: "例",
    exampleText: (
      <>
        色のついた行<strong className="font-mono">[2, 1, 4, 3]</strong>
        を、左から見てみます（外の数字は<strong>2</strong>）。
      </>
    ),
    exampleBuildings: [
      <>
        <strong>2</strong>：見える（いちばん手前）
      </>,
      <>
        <strong>1</strong>：2に隠れて見えない
      </>,
      <>
        <strong>4</strong>：見える（2より高い）
      </>,
      <>
        <strong>3</strong>：4に隠れて見えない
      </>,
    ],
    exampleResult: "見えるビルは2つなので、外の数字と合っています。",
    gotIt: "わかりました",
  },
};
