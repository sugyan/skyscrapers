import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HintAction, HintReason, Technique } from "../engine/types";
import type { Dictionary } from "./en";
import { DICTIONARIES, LOCALES } from "./locale";

const { en, ja } = DICTIONARIES;

// Every kind of reason, with its sentence in each language.
const REASONS: [reason: HintReason, en: string, ja: string][] = [
  [
    { kind: "single-candidate", row: 1, col: 2 },
    "R2C3 has only one remaining candidate.",
    "2行3列は、候補が1つしか残っていません。",
  ],
  [
    { kind: "unique-in-line", line: { row: 0 }, value: 5 },
    "5 can only go in one cell of row 1.",
    "1行目で5が入るマスは1つだけです。",
  ],
  [
    { kind: "unique-in-line", line: { col: 3 }, value: 5 },
    "5 can only go in one cell of column 4.",
    "4列目で5が入るマスは1つだけです。",
  ],
  [
    {
      kind: "set-in-line",
      line: { row: 1 },
      cells: [
        [1, 0],
        [1, 2],
      ],
      values: [1, 2],
    },
    "In row 2, the values {1, 2} are confined to R2C1, R2C3.",
    "2行目の1・2は、2行1列・2行3列に入ると決まっています。",
  ],
  [
    {
      kind: "fish-pattern",
      value: 3,
      base_lines: [{ row: 0 }, { row: 2 }],
      cover_lines: [{ col: 1 }, { col: 4 }],
    },
    "Fish pattern on value 3: candidates in row 1, row 3 are covered by column 2, column 5.",
    "1行目・3行目で3が入る場所は、2列目・5列目だけです。だから、その列のほかのマスに3は入りません。",
  ],
  [
    {
      kind: "fish-pattern",
      value: 3,
      base_lines: [{ col: 1 }, { col: 4 }],
      cover_lines: [{ row: 0 }, { row: 2 }],
    },
    "Fish pattern on value 3: candidates in column 2, column 5 are covered by row 1, row 3.",
    "2列目・5列目で3が入る場所は、1行目・3行目だけです。だから、その行のほかのマスに3は入りません。",
  ],
  [
    { kind: "permutation-elimination", line: { col: 0 }, clue: { top: 0 } },
    "Permutation reasoning on column 1 (top clue of column 1) rules out the eliminated candidates.",
    "1列目の上の数字に合う並びを考えると、この候補はどれにも出てきません。",
  ],
  [
    {
      kind: "dual-clue-permutation-elimination",
      line: { col: 1 },
      clue_a: { top: 1 },
      clue_b: { bottom: 1 },
    },
    "Combining top clue of column 2 and bottom clue of column 2 on column 2 rules out the eliminated candidates.",
    "2列目の上と下の数字の両方に合う並びを考えると、この候補はどれにも出てきません。",
  ],
  [
    {
      kind: "dual-clue-permutation-elimination",
      line: { row: 2 },
      clue_a: { left: 2 },
      clue_b: { right: 2 },
    },
    "Combining left clue of row 3 and right clue of row 3 on row 3 rules out the eliminated candidates.",
    "3行目の左と右の数字の両方に合う並びを考えると、この候補はどれにも出てきません。",
  ],
  [
    {
      kind: "xy-chain-elimination",
      chain: [
        [0, 0],
        [2, 0],
        [2, 2],
      ],
      eliminated_value: 3,
    },
    "XY-Chain R1C1 → R3C1 → R3C3 forces 3 into one of its endpoints, eliminating it from cells seeing both ends.",
    "1行1列→3行1列→3行3列とたどると、両端のどちらかに必ず3が入ります。だから、両端のどちらとも同じ行か列にあるマスに3は入りません。",
  ],
  [
    {
      kind: "als-xz-elimination",
      als_a: [
        [1, 0],
        [1, 1],
      ],
      als_b: [
        [2, 0],
        [2, 4],
      ],
      rcc_value: 5,
      eliminated_value: 4,
    },
    "ALS-XZ: groups {R2C1, R2C2} and {R3C1, R3C5} link through 5, forcing 4 into one of them — so 4 is removed from cells seeing both.",
    "「2行1列・2行2列」と「3行1列・3行5列」の2組は、5でつながっています。どちらかの組に必ず4が入るので、両方の組と同じ行か列にあるマスに4は入りません。",
  ],
  [
    {
      kind: "forcing-chain-elimination",
      assumed_cell: [1, 2],
      assumed_value: 4,
    },
    "Assuming 4 at R2C3 leads to a contradiction, so it can be eliminated.",
    "2行3列を4と仮定すると矛盾するので、4は入りません。",
  ],
  [
    { kind: "initial-clue-constraint", clue: { bottom: 1 } },
    "The bottom clue of column 2 forces this elimination from the start.",
    "2列目の下の数字から、この候補は最初から消せます。",
  ],
  [
    { kind: "visibility-forcing", line: { row: 2 }, clue: { left: 2 } },
    "Visibility analysis on row 3 (left clue of row 3) forces this constraint.",
    "3行目の左の数字に合わせるには、いちばん高いビルより手前のビルがすべて見えなければなりません。",
  ],
  [
    { kind: "visibility-forcing", line: { row: 3 }, clue: { right: 3 } },
    "Visibility analysis on row 4 (right clue of row 4) forces this constraint.",
    "4行目の右の数字に合わせるには、いちばん高いビルより手前のビルがすべて見えなければなりません。",
  ],
];

describe("a hint's reason", () => {
  it.each(REASONS)("$kind", (reason, english, japanese) => {
    expect(en.hint.reason(reason)).toBe(english);
    expect(ja.hint.reason(reason)).toBe(japanese);
  });
});

describe("a hint's actions", () => {
  const place: HintAction = { kind: "place", row: 1, col: 2, value: 3 };
  const eliminate = (row: number, col: number, value: number): HintAction => ({
    kind: "eliminate",
    row,
    col,
    value,
  });

  it("tells what is placed", () => {
    expect(en.hint.actions([place])).toBe("Place 3 at R2C3");
    expect(ja.hint.actions([place])).toBe("2行3列に3を入れる");
  });

  it("tells what is eliminated, in Japanese a cell at a time", () => {
    const actions = [
      eliminate(0, 0, 4),
      eliminate(0, 0, 5),
      eliminate(0, 1, 5),
      eliminate(1, 1, 5),
    ];
    expect(en.hint.actions(actions)).toBe(
      "Eliminate 4 from R1C1, Eliminate 5 from R1C1, Eliminate 5 from R1C2, Eliminate 5 from R2C2",
    );
    expect(ja.hint.actions(actions)).toBe(
      "1行1列の候補から4・5を消す、1行2列の候補から5を消す、2行2列の候補から5を消す",
    );
  });
});

describe("a failed generation", () => {
  it("says how many puzzles were tried, where the engine does", () => {
    expect(en.generate.notFound("expert", 4, "100")).toBe(
      "Couldn't find a expert puzzle for size 4 in 100 attempts. Try another seed, a different size, or a lower difficulty.",
    );
    expect(en.generate.notFound("easy", 8, null)).toBe(
      "Couldn't find a easy puzzle for size 8 in the configured number of attempts. Try another seed, a different size, or a lower difficulty.",
    );
    expect(ja.generate.notFound("expert", 4, "100")).toBe(
      "4×4の「激ムズ」の問題は、100回試しても見つかりませんでした。シード、サイズ、難易度のどれかを変えてみてください。",
    );
    expect(ja.generate.notFound("easy", 8, null)).toBe(
      "8×8の「簡単」の問題は、何度か試しても見つかりませんでした。シード、サイズ、難易度のどれかを変えてみてください。",
    );
  });
});

// Every text of a dictionary: its strings, what its JSX reads as, and what its
// functions build from an example.
function texts(t: Dictionary): string[] {
  const read = (node: ReactNode) =>
    renderToStaticMarkup(node).replace(/<[^>]*>/g, "");
  const collect = (value: unknown): string[] => {
    if (typeof value === "string") return [value];
    if (isValidElement(value)) return [read(value)];
    if (typeof value === "object" && value !== null) {
      return Object.values(value).flatMap(collect);
    }
    return [];
  };
  return [
    ...collect(t),
    t.controls.highlighting(3),
    t.controls.used(1),
    t.controls.used(2),
    t.hint.cell(1, 2),
    t.hint.confirmed(3),
    t.hint.failed("engine error"),
    t.hint.actions([{ kind: "place", row: 1, col: 2, value: 3 }]),
    ...REASONS.map(([reason]) => t.hint.reason(reason)),
    t.generate.failed("engine error"),
    t.generate.notFound("easy", 4, "100"),
    t.generate.seedOf("1"),
    t.generate.lastSeed("1"),
  ];
}

describe.each(LOCALES)("the %s dictionary", (locale) => {
  const t = DICTIONARIES[locale];

  it("has every text", () => {
    for (const text of texts(t)) expect(text.trim()).not.toBe("");
  });

  it("names and describes every technique, each by a name of its own", () => {
    const names = Object.keys(t.hint.techniques) as Technique[];
    expect(Object.keys(t.hint.descriptions).sort()).toEqual([...names].sort());
    expect(new Set(Object.values(t.hint.techniques)).size).toBe(names.length);
  });
});

describe("the Japanese dictionary", () => {
  const JAPANESE = "[\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Han}]";

  it("leaves nothing in English but names", () => {
    const english = texts(ja).filter(
      (text) => !new RegExp(JAPANESE, "u").test(text),
    );
    expect(english).toEqual(["Skyscrapers", "X-Wing", "ALS-XZ"]);
  });

  it("puts no space beside Japanese text", () => {
    const spaced = new RegExp(`${JAPANESE}\\s|\\s${JAPANESE}`, "u");
    expect(texts(ja).filter((text) => spaced.test(text))).toEqual([]);
  });
});
