# Talangin

Web app ringan untuk menghitung split bill makan siang kantor (ShopeeFood Group Order), membuat gambar struk & teks siap copas ke WhatsApp, serta melacak status bayar dan buku utang.

## Fitur Utama
- **Scan Screenshot Otomatis (Gemini API):** Upload atau `Ctrl+V` beberapa screenshot ShopeeFood sekaligus — otomatis menggabungkan item overlap, menghitung harga satuan untuk `qty > 1`, serta membaca diskon, ongkir, & biaya layanan.
- **Edit Cepat & Input Manual (Hybrid):** Form tambah item cepat di bagian atas, daftar pesanan ringkas, toggle **Ekstra** (bebas biaya layanan/ongkir), dan multi-group (`Group 1`, `Group 2`, dst.).
- **Chat WA & Gambar Struk (PNG):** Salin teks WhatsApp atau **Copy Gambar Struk** (langsung `Ctrl+V` ke grup WA) dengan rincian per orang, harga asli coret, dan potongan diskon lengkap.
- **Checklist Bayar, Pocket & Buku Utang:** Tandai pelunasan per pocket (**Mandiri, SeaBank, GoPay, SPay, Cash**) lengkap dengan rekap mutasi & **Buku Utang** lintas histori.
- **Tema Musim & Hari Besar Indonesia:** Mode **Auto (Kalender)**, **Polos**, **Dark Mode**, **4 Musim** (*Spring, Summer, Autumn, Winter*), serta **Hari Besar Indonesia** (*Natal, Ramadan, Imlek, Nyepi, Waisak, 17 Agustus*) dengan animasi latar belakang halus & opsi *Kurangi Animasi*.
- **Privasi & Keamanan:**
  - Tidak ada form atau penyimpanan nomor rekening / e-wallet.
  - BYOK (*Bring Your Own Key*): Gemini API Key hanya dipakai langsung dari browser pengguna ke Google (`store: false`) dan tidak pernah disertakan dalam kode.
  - Export/Import Backup `.json` hanya berisi histori pesanan (API Key tidak ikut diekspor).

## Cara Pakai
1. Buka langsung `index.html` di browser (tanpa perlu install Node.js atau proses build).
2. Untuk hosting gratis agar bisa dibuka di HP/publik: aktifkan **GitHub Pages** pada repository ini, atau deploy folder langsung ke **Netlify Drop** / **Vercel**.
