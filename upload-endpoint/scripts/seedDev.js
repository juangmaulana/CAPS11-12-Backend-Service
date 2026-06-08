/**
 * Seed development data: the 5 invasive species + 2 test accounts.
 *
 * Usage: npm run seed:dev
 *
 * Behavior:
 *   - Fully idempotent — running this twice produces the same DB state as once.
 *     Plants use INSERT ... WHERE NOT EXISTS (scientific_name has only a non-unique
 *     index); accounts use INSERT ... ON CONFLICT (email) DO NOTHING (email is UNIQUE).
 *   - DEV ONLY: refuses to run when NODE_ENV === 'production'.
 *
 * The `users` table is shared with auth-service, so accounts are written with the
 * columns auth-service uses (`name`, `password_hash`) and hashed with bcryptjs
 * (rounds 10 by default) — the produced hash is verified by auth-service's login.
 *
 * Requires `npm run db:migrate` first (roles must exist).
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

// The canonical 5 Baluran species (CLAUDE.md §18 + python-service/model_handler.py).
// NOTE: `enviromental_impact` is the canonical typo (no second 'n') — do not "fix" it.
//       The `order` key maps to the quoted "order" column (reserved word) below.
const PLANTS = [
    {
        scientific_name: 'Vachellia nilotica',
        common_name: 'Akasia Arab',
        kingdom: 'Plantae',
        phylum: 'Tracheophyta',
        class: 'Magnoliopsida',
        order: 'Fabales',
        family: 'Fabaceae',
        genus: 'Vachellia',
        species: 'Vachellia nilotica',
        botanical_description: 'Pohon atau semak berduri dengan tinggi 5-20 meter. Kulit kayu berwarna coklat gelap dengan celah-celah vertikal. Daun menyirip ganda dengan 3-6 pasang daun majemuk. Bunga berwarna kuning cerah berbentuk bola. Polong berwarna abu-abu kehijauan, berbentuk seperti kalung manik-manik.',
        ecological_information: 'Tumbuh di daerah kering dan semi-kering, toleran terhadap kekeringan dan genangan air. Berkembang biak melalui biji yang disebarkan oleh hewan. Di Baluran, menyebar luas di savana dan mengancam habitat alami.',
        enviromental_impact: 'Mengubah struktur savana alami Baluran secara drastis. Membentuk semak belukar padat yang menghalangi pertumbuhan rumput savana. Mengurangi keanekaragaman hayati flora dan fauna asli. Mempersulit pergerakan satwa liar seperti banteng dan rusa.',
        source_reference: 'Irawan, B. et al. (2020). Invasive Plant Management in Baluran National Park. BRIN Research Report.',
        image_reference: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Vachellia_nilotica.jpg',
        image_path: 'https://placeholder.r2.dev/species/vachellia-nilotica.jpg',
        is_detectable: true
    },
    {
        scientific_name: 'Ageratum conyzoides',
        common_name: 'Babadotan',
        kingdom: 'Plantae',
        phylum: 'Tracheophyta',
        class: 'Magnoliopsida',
        order: 'Asterales',
        family: 'Asteraceae',
        genus: 'Ageratum',
        species: 'Ageratum conyzoides',
        botanical_description: 'Tanaman herba tegak tahunan dengan tinggi 30-80 cm. Batang berbulu halus berwarna hijau keunguan. Daun berbentuk oval dengan tepi bergerigi, berwarna hijau dengan permukaan berbulu. Bunga berwarna biru-ungu muda, tersusun dalam kelompok di ujung cabang.',
        ecological_information: 'Tumbuh subur di daerah terbuka, pinggir jalan, dan lahan terganggu. Berkembang biak sangat cepat melalui biji. Toleran terhadap berbagai kondisi tanah dan iklim tropis.',
        enviromental_impact: 'Menghasilkan allelopati yang menghambat pertumbuhan tanaman asli. Berkompetisi dengan vegetasi asli dalam penyerapan nutrisi dan cahaya. Dapat membentuk hamparan padat yang menekan regenerasi tumbuhan lokal di Baluran.',
        source_reference: 'Tjitrosoedirdjo, S. (2015). Weed Flora of Indonesia. IPB Press.',
        image_reference: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8c/Ageratum_conyzoides.jpg',
        image_path: 'https://placeholder.r2.dev/species/ageratum-conyzoides.jpg',
        is_detectable: true
    },
    {
        scientific_name: 'Lantana camara',
        common_name: 'Tembelekan',
        kingdom: 'Plantae',
        phylum: 'Tracheophyta',
        class: 'Magnoliopsida',
        order: 'Lamiales',
        family: 'Verbenaceae',
        genus: 'Lantana',
        species: 'Lantana camara',
        botanical_description: 'Semak tegak atau memanjat dengan tinggi 1-4 meter. Batang berduri dengan penampang persegi, berbulu kasar. Daun berbentuk oval dengan tepi bergerigi, permukaan kasar seperti amplas. Bunga berwarna majemuk (kuning, oranye, merah, pink) dalam satu tandan yang berubah warna seiring pematangan.',
        ecological_information: 'Sangat invasif di daerah tropis dan subtropis. Tumbuh di tepi hutan, savana, dan daerah terganggu. Buah berwarna hitam disebarkan oleh burung sehingga penyebarannya sangat cepat.',
        enviromental_impact: 'Termasuk 100 spesies invasif terburuk dunia. Membentuk semak tebal yang tidak dapat ditembus oleh hewan. Racun bagi sebagian besar mamalia herbivora. Mengurangi keanekaragaman hayati secara signifikan dan mengancam habitat satwa liar Baluran.',
        source_reference: 'Wahyuni, I. et al. (2019). Lantana camara Invasion in Baluran National Park. Jurnal Biologi Indonesia.',
        image_reference: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b5/Lantana_camara.jpg',
        image_path: 'https://placeholder.r2.dev/species/lantana-camara.jpg',
        is_detectable: true
    },
    {
        scientific_name: 'Clitoria ternatea',
        common_name: 'Kembang Telang',
        kingdom: 'Plantae',
        phylum: 'Tracheophyta',
        class: 'Magnoliopsida',
        order: 'Fabales',
        family: 'Fabaceae',
        genus: 'Clitoria',
        species: 'Clitoria ternatea',
        botanical_description: 'Tanaman memanjat tahunan dengan panjang hingga 5 meter. Daun menyirip dengan 5-7 anak daun berbentuk oval. Bunga sangat khas berwarna biru-ungu tua dengan putik kuning, kadang putih atau merah muda. Polong pipih berwarna hijau berubah coklat saat matang.',
        ecological_information: 'Tumbuh merambat pada tanaman lain, pagar, atau permukaan apapun. Toleran terhadap kekeringan dan berbagai jenis tanah. Biji disebarkan saat polong pecah secara mekanis.',
        enviromental_impact: 'Membelit dan mematikan tanaman inang yang dijadikan sandarannya. Membentuk tutupan padat yang menghalangi sinar matahari bagi tanaman di bawahnya. Kompetitor kuat dalam memperebutkan ruang dan nutrisi dengan vegetasi asli Baluran.',
        source_reference: 'Setiawan, A. (2018). Invasive Legumes in East Java National Parks. LIPI Botanical Survey.',
        image_reference: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Clitoria_ternatea.jpg',
        image_path: 'https://placeholder.r2.dev/species/clitoria-ternatea.jpg',
        is_detectable: true
    },
    {
        scientific_name: 'Merremia hederacea',
        common_name: 'Daun Mangkok Liar',
        kingdom: 'Plantae',
        phylum: 'Tracheophyta',
        class: 'Magnoliopsida',
        order: 'Solanales',
        family: 'Convolvulaceae',
        genus: 'Merremia',
        species: 'Merremia hederacea',
        botanical_description: 'Tanaman memanjat atau merayap dengan batang ramping. Daun berbentuk seperti jantung atau ginjal, tepi bergerigi atau berlekuk. Bunga berbentuk terompet kecil berwarna kuning pucat. Biji berwarna coklat gelap dengan permukaan berbulu halus.',
        ecological_information: 'Merambat agresif pada vegetasi yang ada. Tumbuh cepat di daerah lembab, tepi hutan, dan semak-semak. Berkembang biak melalui biji yang tersebar oleh angin dan hewan.',
        enviromental_impact: 'Melilit dan menutupi kanopi pohon-pohon asli, menghalangi fotosintesis. Dapat mematikan pohon dewasa jika dibiarkan berkembang. Mengubah struktur dan komposisi vegetasi hutan di kawasan Baluran secara bertahap.',
        source_reference: 'Nugroho, R. & Priyadi, H. (2021). Convolvulaceae Invasion in Baluran National Park. Berita Biologi.',
        image_reference: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Merremia_hederacea.jpg',
        image_path: 'https://placeholder.r2.dev/species/merremia-hederacea.jpg',
        is_detectable: true
    }
];

// Dev test accounts. Passwords are plain here (dev only) and bcrypt-hashed before insert.
const ACCOUNTS = [
    { label: 'Ranger ', name: 'ranger_test', email: 'ranger@brin-baluran.dev', password: 'ranger123', role: 'ranger' },
    { label: 'Visitor', name: 'visitor_test', email: 'visitor@brin-baluran.dev', password: 'visitor123', role: 'visitor' }
];

async function seedDev() {
    if (process.env.NODE_ENV === 'production') {
        console.error('[seed:dev] Refusing to run with NODE_ENV=production. This seed is dev-only.');
        process.exit(1);
    }

    const rounds = parseInt(process.env.BCRYPT_ROUNDS, 10) || 10;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // ── Part 1: Plants ──────────────────────────────────────────────────────
        // "order" is a reserved word — quoted in the column list. scientific_name has
        // only a NON-unique index (idx_plants_scientific_name), so ON CONFLICT can't
        // target it. We guard each insert with an existence check (no DELETE+re-INSERT),
        // which keeps the seed idempotent and lets VALUES infer column types cleanly.
        let plantsInserted = 0;
        for (const p of PLANTS) {
            const exists = await client.query(
                'SELECT 1 FROM plants WHERE scientific_name = $1',
                [p.scientific_name]
            );
            if (exists.rowCount > 0) continue; // already seeded — skip
            await client.query(
                `INSERT INTO plants
                    (scientific_name, common_name, kingdom, phylum, class, "order",
                     family, genus, species, botanical_description, ecological_information,
                     enviromental_impact, source_reference, image_path, image_reference, is_detectable)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
                [
                    p.scientific_name, p.common_name, p.kingdom, p.phylum, p.class, p.order,
                    p.family, p.genus, p.species, p.botanical_description, p.ecological_information,
                    p.enviromental_impact, p.source_reference, p.image_path, p.image_reference, p.is_detectable
                ]
            );
            plantsInserted++;
        }
        const plantsSkipped = PLANTS.length - plantsInserted;
        console.log(`[seed:dev] Plants:    ${PLANTS.length} processed (${plantsInserted} inserted, ${plantsSkipped} skipped — already existed)`);

        // ── Part 2: Test accounts ───────────────────────────────────────────────
        // The `users` table is shared with auth-service: columns are `name` and
        // `password_hash` (not username/password). role_id is looked up dynamically
        // (IDs differ across environments).
        let accountsInserted = 0;
        const accountOutcomes = [];
        for (const acc of ACCOUNTS) {
            const roleResult = await client.query('SELECT id FROM roles WHERE name = $1', [acc.role]);
            if (roleResult.rows.length === 0) {
                throw new Error(`Role '${acc.role}' not found. Run \`npm run db:migrate\` first.`);
            }
            const roleId = roleResult.rows[0].id;

            const hash = await bcrypt.hash(acc.password, rounds);
            const result = await client.query(
                `INSERT INTO users (name, email, password_hash, role_id)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (email) DO NOTHING
                 RETURNING id`,
                [acc.name, acc.email, hash, roleId]
            );
            const inserted = result.rowCount === 1;
            if (inserted) accountsInserted++;
            accountOutcomes.push({ acc, inserted });
        }
        const accountsSkipped = ACCOUNTS.length - accountsInserted;
        console.log(`[seed:dev] Accounts:  ${ACCOUNTS.length} processed (${accountsInserted} inserted, ${accountsSkipped} skipped — already existed)`);

        await client.query('COMMIT');

        // Print credentials only for freshly-inserted accounts.
        for (const { acc, inserted } of accountOutcomes) {
            if (inserted) {
                console.log(`[seed:dev] ${acc.label} — email: ${acc.email}  password: ${acc.password}`);
            } else {
                console.log(`[seed:dev] ${acc.label.trim()} — already exists, skipped.`);
            }
        }

        console.log('[seed:dev] Done.');
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('[seed:dev] Failed:', err.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

seedDev();
