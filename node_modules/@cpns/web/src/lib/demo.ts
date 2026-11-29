export type Category = "TWK" | "TIU" | "TKP";
export type Option = { label: string; text: string; score?: number };
export type Question = {
  id: string; category: Category; topic: string; text: string;
  options: Option[]; answer?: string; explanation: string; trick: string;
  image?: string;
};

export const demoQuestions: Question[] = [
  {
    id: "twk-1", category: "TWK", topic: "Pancasila",
    text: "Dalam musyawarah warga, dua kelompok memiliki usulan berbeda. Sikap yang paling mencerminkan sila keempat Pancasila adalah ...",
    options: [
      {label:"A",text:"Memaksakan usulan kelompok mayoritas."},
      {label:"B",text:"Menyerahkan keputusan kepada satu orang."},
      {label:"C",text:"Mendengarkan pendapat dan mengambil keputusan bersama."},
      {label:"D",text:"Menghindari diskusi agar tidak terjadi konflik."},
      {label:"E",text:"Mengikuti pendapat orang yang paling berpengaruh."}
    ],
    answer:"C",
    explanation:"Sila keempat menekankan musyawarah, kebijaksanaan, dan penghargaan terhadap pendapat dalam mengambil keputusan bersama.",
    trick:"Ingat kata kunci sila keempat: musyawarah, perwakilan, kebijaksanaan, dan keputusan bersama."
  },
  {
    id: "tiu-1", category: "TIU", topic: "Penalaran figural",
    text: "Perhatikan urutan bentuk berikut. Bentuk selanjutnya mengikuti pola jumlah sisi yang bertambah satu: segitiga, persegi, segilima. Bentuk berikutnya adalah ...",
    options: [
      {label:"A",text:"Lingkaran"},
      {label:"B",text:"Segitiga"},
      {label:"C",text:"Segienam"},
      {label:"D",text:"Persegi"},
      {label:"E",text:"Segidelapan"}
    ],
    answer:"C",
    image:"figural",
    explanation:"Jumlah sisi bertambah satu: segitiga memiliki 3 sisi, persegi 4 sisi, segilima 5 sisi, sehingga berikutnya segienam dengan 6 sisi.",
    trick:"Untuk soal figural, hitung sisi atau objek terlebih dahulu. Setelah itu periksa rotasi, posisi, arsiran, dan ukuran."
  },
  {
    id: "tkp-1", category: "TKP", topic: "Pelayanan publik",
    text: "Sistem antrean layanan sedang mengalami gangguan. Beberapa masyarakat mulai mengeluh. Apa tindakan Anda?",
    options: [
      {label:"A",text:"Meminta masyarakat menunggu tanpa penjelasan.",score:2},
      {label:"B",text:"Menjelaskan kendala, mengatur antrean sementara, dan berkoordinasi mencari solusi.",score:5},
      {label:"C",text:"Mendahulukan orang yang paling keras mengeluh.",score:3},
      {label:"D",text:"Menghentikan pelayanan sampai sistem pulih.",score:1},
      {label:"E",text:"Menyalahkan petugas teknis di depan masyarakat.",score:0}
    ],
    explanation:"Opsi B paling baik karena menggabungkan komunikasi transparan, orientasi pelayanan, koordinasi, dan pencarian solusi.",
    trick:"Dalam TKP, prioritaskan pelayanan, integritas, tanggung jawab, komunikasi, kolaborasi, dan kepatuhan prosedur."
  }
];

export function getSavedName() {
  return localStorage.getItem("cpns_participant_name") || "";
}
