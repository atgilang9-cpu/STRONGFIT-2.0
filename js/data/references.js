// Referensi ilmiah yang mendasari rekomendasi aplikasi. Setiap entri menyebut bagian aplikasi yang memakainya.
// DOI diverifikasi lewat PubMed/penerbit pada 16 Des 2026 (kecuali Epley 1985: buku/pamflet tanpa DOI).
export const REFERENCES = [
  {
    id: 'acsm2009', authors: 'Ratamess NA, Alvar BA, Evetoch TK, Housh TJ, Kibler WB, Kraemer WJ, Triplett NT', year: 2009,
    title: 'American College of Sports Medicine position stand. Progression models in resistance training for healthy adults',
    source: 'Medicine & Science in Sports & Exercise 41(3):687-708', doi: '10.1249/MSS.0b013e3181915670',
    usedFor: 'Kerangka progressive overload, rentang repetisi, frekuensi, dan interval istirahat per tujuan.',
  },
  {
    id: 'schoenfeld2017vol', authors: 'Schoenfeld BJ, Ogborn D, Krieger JW', year: 2017,
    title: 'Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis',
    source: 'Journal of Sports Sciences 35(11):1073-1082', doi: '10.1080/02640414.2016.1210197',
    usedFor: 'Panduan volume mingguan (set langsung per otot) pada panel volume program.',
  },
  {
    id: 'schoenfeld2016freq', authors: 'Schoenfeld BJ, Ogborn D, Krieger JW', year: 2016,
    title: 'Effects of resistance training frequency on measures of muscle hypertrophy: a systematic review and meta-analysis',
    source: 'Sports Medicine 46(11):1689-1697', doi: '10.1007/s40279-016-0543-8',
    usedFor: 'Dasar pemilihan split dengan frekuensi sekitar 2x per minggu per otot besar (meta-analisis ini menemukan 2x unggul dari 1x).',
  },
  {
    id: 'schoenfeld2019freq', authors: 'Schoenfeld BJ, Grgic J, Krieger J', year: 2019,
    title: 'How many times per week should a muscle be trained to maximize muscle hypertrophy? A systematic review and meta-analysis of studies examining the effects of resistance training frequency',
    source: 'Journal of Sports Sciences 37(11):1286-1295', doi: '10.1080/02640414.2018.1555906',
    usedFor: 'Pengimbang: bila volume mingguan disamakan, pengaruh frekuensi kecil. Karena itu frekuensi diperlakukan sebagai alat membagi volume, bukan aturan kaku.',
  },
  {
    id: 'schoenfeld2017load', authors: 'Schoenfeld BJ, Grgic J, Ogborn D, Krieger JW', year: 2017,
    title: 'Strength and hypertrophy adaptations between low- vs. high-load resistance training: a systematic review and meta-analysis',
    source: 'Journal of Strength and Conditioning Research 31(12):3508-3523', doi: '10.1519/JSC.0000000000002200',
    usedFor: 'Rentang repetisi hipertrofi yang luas (beban ringan-berat efektif bila dekat kegagalan) dan beban lebih berat untuk kekuatan.',
  },
  {
    id: 'ralston2017', authors: 'Ralston GW, Kilgore L, Wyatt FB, Baker JS', year: 2017,
    title: 'The effect of weekly set volume on strength gain: a meta-analysis',
    source: 'Sports Medicine 47(12):2585-2601', doi: '10.1007/s40279-017-0762-7',
    usedFor: 'Volume set untuk kekuatan; hasil menurun (diminishing returns) pada volume tinggi.',
  },
  {
    id: 'schoenfeld2016rest', authors: 'Schoenfeld BJ, Pope ZK, Benik FM, Hester GM, Sellers J, Nooner JL, Schnaiter JA, Bond-Williams KE, Carter AS, Ross CL, Just BL, Henselmans M, Krieger JW', year: 2016,
    title: 'Longer interset rest periods enhance muscle strength and hypertrophy in resistance-trained men',
    source: 'Journal of Strength and Conditioning Research 30(7):1805-1812', doi: '10.1519/JSC.0000000000001272',
    usedFor: 'Istirahat lebih panjang (sekitar 2-3 menit) untuk angkatan utama.',
  },
  {
    id: 'zourdos2016', authors: 'Zourdos MC, Klemp A, Dolan C, Quiles JM, Schau KA, Jo E, Helms E, Esgro B, Duncan S, Garcia Merino S, Blanco R', year: 2016,
    title: 'Novel resistance training-specific rating of perceived exertion scale measuring repetitions in reserve',
    source: 'Journal of Strength and Conditioning Research 30(1):267-275', doi: '10.1519/JSC.0000000000001049',
    usedFor: 'Dasar penggunaan RIR/RPE sebagai pelengkap persentase 1RM.',
  },
  {
    id: 'helms2016', authors: 'Helms ER, Cronin J, Storey A, Zourdos MC', year: 2016,
    title: 'Application of the repetitions in reserve-based rating of perceived exertion scale for resistance training',
    source: 'Strength and Conditioning Journal 38(4):42-49', doi: '10.1519/SSC.0000000000000218',
    usedFor: 'Cara menetapkan target RIR dan menyesuaikan beban dari RIR.',
  },
  {
    id: 'epley1985', authors: 'Epley B', year: 1985,
    title: 'Poundage chart', source: 'Boyd Epley Workout. Lincoln, NE: Body Enterprises', doi: null,
    usedFor: 'Rumus estimasi 1RM: beban x (1 + repetisi / 30). Estimasi paling akurat pada repetisi rendah.',
  },
];
