import { describe, expect, it } from "vitest";
import { prefectureHealthRateTenThousandths } from "./prefecture-health-rate";

describe("prefectureHealthRateTenThousandths", () => {
  const cases = [
    ["北海道", 1028],
    ["青森県", 985],
    ["岩手県", 951],
    ["宮城県", 1010],
    ["秋田県", 1001],
    ["山形県", 975],
    ["福島県", 950],
    ["茨城県", 952],
    ["栃木県", 982],
    ["群馬県", 968],
    ["埼玉県", 967],
    ["千葉県", 973],
    ["東京都", 985],
    ["神奈川県", 992],
    ["新潟県", 921],
    ["富山県", 959],
    ["石川県", 970],
    ["福井県", 971],
    ["山梨県", 955],
    ["長野県", 963],
    ["岐阜県", 980],
    ["静岡県", 961],
    ["愛知県", 993],
    ["三重県", 977],
    ["滋賀県", 988],
    ["京都府", 989],
    ["大阪府", 1013],
    ["兵庫県", 1012],
    ["奈良県", 991],
    ["和歌山県", 1006],
    ["鳥取県", 986],
    ["島根県", 994],
    ["岡山県", 1005],
    ["広島県", 978],
    ["山口県", 1015],
    ["徳島県", 1024],
    ["香川県", 1002],
    ["愛媛県", 998],
    ["高知県", 1005],
    ["福岡県", 1011],
    ["佐賀県", 1055],
    ["長崎県", 1006],
    ["熊本県", 1008],
    ["大分県", 1008],
    ["宮崎県", 977],
    ["鹿児島県", 1013],
    ["沖縄県", 944],
  ] as const;

  it("contains the official FY2026 rate for every prefecture", () => {
    for (const [prefecture, rate] of cases) {
      expect(prefectureHealthRateTenThousandths[prefecture]).toBe(rate);
    }
    expect(Object.keys(prefectureHealthRateTenThousandths)).toHaveLength(47);
  });
});
