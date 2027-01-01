export type PremiumGradeRow = {
  grade: number;
  pensionGrade: number | null;
  lowerYen: number;
  upperYen: number | null;
  standardRemunerationYen: number;
};

export const premiumGradeTable: readonly PremiumGradeRow[] = [
  { grade: 1, pensionGrade: null, lowerYen: 58000, upperYen: 63000, standardRemunerationYen: 58000 },
  { grade: 2, pensionGrade: null, lowerYen: 63000, upperYen: 73000, standardRemunerationYen: 68000 },
  { grade: 3, pensionGrade: null, lowerYen: 73000, upperYen: 83000, standardRemunerationYen: 78000 },
  { grade: 4, pensionGrade: 1, lowerYen: 83000, upperYen: 93000, standardRemunerationYen: 88000 },
  { grade: 5, pensionGrade: 2, lowerYen: 93000, upperYen: 101000, standardRemunerationYen: 98000 },
  { grade: 6, pensionGrade: 3, lowerYen: 101000, upperYen: 107000, standardRemunerationYen: 104000 },
  { grade: 7, pensionGrade: 4, lowerYen: 107000, upperYen: 114000, standardRemunerationYen: 110000 },
  { grade: 8, pensionGrade: 5, lowerYen: 114000, upperYen: 122000, standardRemunerationYen: 118000 },
  { grade: 9, pensionGrade: 6, lowerYen: 122000, upperYen: 130000, standardRemunerationYen: 126000 },
  { grade: 10, pensionGrade: 7, lowerYen: 130000, upperYen: 138000, standardRemunerationYen: 134000 },
  { grade: 11, pensionGrade: 8, lowerYen: 138000, upperYen: 146000, standardRemunerationYen: 142000 },
  { grade: 12, pensionGrade: 9, lowerYen: 146000, upperYen: 155000, standardRemunerationYen: 150000 },
  { grade: 13, pensionGrade: 10, lowerYen: 155000, upperYen: 165000, standardRemunerationYen: 160000 },
  { grade: 14, pensionGrade: 11, lowerYen: 165000, upperYen: 175000, standardRemunerationYen: 170000 },
  { grade: 15, pensionGrade: 12, lowerYen: 175000, upperYen: 185000, standardRemunerationYen: 180000 },
  { grade: 16, pensionGrade: 13, lowerYen: 185000, upperYen: 195000, standardRemunerationYen: 190000 },
  { grade: 17, pensionGrade: 14, lowerYen: 195000, upperYen: 210000, standardRemunerationYen: 200000 },
  { grade: 18, pensionGrade: 15, lowerYen: 210000, upperYen: 230000, standardRemunerationYen: 220000 },
  { grade: 19, pensionGrade: 16, lowerYen: 230000, upperYen: 250000, standardRemunerationYen: 240000 },
  { grade: 20, pensionGrade: 17, lowerYen: 250000, upperYen: 270000, standardRemunerationYen: 260000 },
  { grade: 21, pensionGrade: 18, lowerYen: 270000, upperYen: 290000, standardRemunerationYen: 280000 },
  { grade: 22, pensionGrade: 19, lowerYen: 290000, upperYen: 310000, standardRemunerationYen: 300000 },
  { grade: 23, pensionGrade: 20, lowerYen: 310000, upperYen: 330000, standardRemunerationYen: 320000 },
  { grade: 24, pensionGrade: 21, lowerYen: 330000, upperYen: 350000, standardRemunerationYen: 340000 },
  { grade: 25, pensionGrade: 22, lowerYen: 350000, upperYen: 370000, standardRemunerationYen: 360000 },
  { grade: 26, pensionGrade: 23, lowerYen: 370000, upperYen: 395000, standardRemunerationYen: 380000 },
  { grade: 27, pensionGrade: 24, lowerYen: 395000, upperYen: 425000, standardRemunerationYen: 410000 },
  { grade: 28, pensionGrade: 25, lowerYen: 425000, upperYen: 455000, standardRemunerationYen: 440000 },
  { grade: 29, pensionGrade: 26, lowerYen: 455000, upperYen: 485000, standardRemunerationYen: 470000 },
  { grade: 30, pensionGrade: 27, lowerYen: 485000, upperYen: 515000, standardRemunerationYen: 500000 },
  { grade: 31, pensionGrade: 28, lowerYen: 515000, upperYen: 545000, standardRemunerationYen: 530000 },
  { grade: 32, pensionGrade: 29, lowerYen: 545000, upperYen: 575000, standardRemunerationYen: 560000 },
  { grade: 33, pensionGrade: 30, lowerYen: 575000, upperYen: 605000, standardRemunerationYen: 590000 },
  { grade: 34, pensionGrade: 31, lowerYen: 605000, upperYen: 635000, standardRemunerationYen: 620000 },
  { grade: 35, pensionGrade: 32, lowerYen: 635000, upperYen: 665000, standardRemunerationYen: 650000 },
  { grade: 36, pensionGrade: null, lowerYen: 665000, upperYen: 695000, standardRemunerationYen: 680000 },
  { grade: 37, pensionGrade: null, lowerYen: 695000, upperYen: 730000, standardRemunerationYen: 710000 },
  { grade: 38, pensionGrade: null, lowerYen: 730000, upperYen: 770000, standardRemunerationYen: 750000 },
  { grade: 39, pensionGrade: null, lowerYen: 770000, upperYen: 810000, standardRemunerationYen: 790000 },
  { grade: 40, pensionGrade: null, lowerYen: 810000, upperYen: 855000, standardRemunerationYen: 830000 },
  { grade: 41, pensionGrade: null, lowerYen: 855000, upperYen: 905000, standardRemunerationYen: 880000 },
  { grade: 42, pensionGrade: null, lowerYen: 905000, upperYen: 955000, standardRemunerationYen: 930000 },
  { grade: 43, pensionGrade: null, lowerYen: 955000, upperYen: 1005000, standardRemunerationYen: 980000 },
  { grade: 44, pensionGrade: null, lowerYen: 1005000, upperYen: 1055000, standardRemunerationYen: 1030000 },
  { grade: 45, pensionGrade: null, lowerYen: 1055000, upperYen: 1115000, standardRemunerationYen: 1090000 },
  { grade: 46, pensionGrade: null, lowerYen: 1115000, upperYen: 1175000, standardRemunerationYen: 1150000 },
  { grade: 47, pensionGrade: null, lowerYen: 1175000, upperYen: 1235000, standardRemunerationYen: 1210000 },
  { grade: 48, pensionGrade: null, lowerYen: 1235000, upperYen: 1295000, standardRemunerationYen: 1270000 },
  { grade: 49, pensionGrade: null, lowerYen: 1295000, upperYen: 1355000, standardRemunerationYen: 1330000 },
  { grade: 50, pensionGrade: null, lowerYen: 1355000, upperYen: null, standardRemunerationYen: 1390000 },
];

export const careRateTenThousandths = 162;
export const supportRateTenThousandths = 23;
export const pensionRateTenThousandths = 1830;
