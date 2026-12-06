
import streamlit as st
import pandas as pd
import numpy as np
import plotly.express as px
import plotly.graph_objects as go
from pathlib import Path

# =====================================================
# 1. KONFIGURASI HALAMAN
# =====================================================

st.set_page_config(
    page_title="Nusa Insight | Indonesia",
    page_icon="🌏",
    layout="wide",
    initial_sidebar_state="expanded"
)

BASE_DIR = Path(__file__).parent
DATA_PATH = BASE_DIR / "indonesia_socioeconomic_clean(2).csv"
IMAGE_PATH = BASE_DIR / "assets" / "indonesia.jpg"


# =====================================================
# 2. DESAIN CSS
# =====================================================

st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap');

html, body, [class*="css"] {
    font-family: 'DM Sans', sans-serif;
}

.stApp {
    background-color: #F4F7FA;
    color: #1B2B40;
}

[data-testid="stSidebar"] {
    background-color: #12243A;
}

[data-testid="stSidebar"] * {
    color: #F3F7FA;
}

.brand {
    font-family: 'Manrope';
    font-size: 23px;
    font-weight: 800;
    padding: 15px 0 25px;
    color: white;
}

.brand span {
    color: #5ED1BE;
}

.eyebrow {
    color: #138A80;
    font-size: 10px;
    letter-spacing: 2px;
    font-weight: 700;
}

.hero {
    background: linear-gradient(
        90deg,
        rgba(12, 30, 49, 0.94),
        rgba(12, 30, 49, 0.45)
    );
    border-radius: 18px;
    padding: 35px;
    min-height: 210px;
    color: white;
    display: flex;
    flex-direction: column;
    justify-content: center;
    margin-bottom: 25px;
    background-size: cover;
    background-position: center;
}

.hero h2 {
    color: white !important;
    font-family: 'Manrope';
    font-size: 29px;
    margin-bottom: 8px;
}

.hero p {
    color: #E3EBF2;
    max-width: 650px;
    font-size: 14px;
    line-height: 1.7;
}

.metric-card {
    background: white;
    border: 1px solid #E7EDF2;
    border-radius: 15px;
    padding: 19px;
    min-height: 120px;
    box-shadow: 0 5px 18px rgba(20, 40, 60, 0.035);
}

.metric-label {
    color: #7C8A9A;
    font-size: 12px;
    font-weight: 600;
}

.metric-value {
    font-family: 'Manrope';
    font-size: 27px;
    font-weight: 800;
    color: #182B42;
    margin-top: 10px;
}

.metric-note {
    color: #9AA6B4;
    font-size: 11px;
    margin-top: 5px;
}

.section-title {
    font-family: 'Manrope';
    font-weight: 800;
    font-size: 18px;
    color: #1A2B40;
    margin-top: 22px;
}

.section-subtitle {
    color: #8995A4;
    font-size: 12px;
    margin-bottom: 14px;
}

.insight {
    background: white;
    border: 1px solid #E7EDF2;
    border-radius: 13px;
    padding: 17px;
    margin-bottom: 10px;
    color: #455468;
    line-height: 1.6;
}

.footer {
    border-top: 1px solid #E5EAF0;
    margin-top: 35px;
    padding: 18px 0;
    color: #98A3B0;
    font-size: 11px;
}
</style>
""", unsafe_allow_html=True)


# =====================================================
# 3. MEMUAT DAN MEMBERSIHKAN DATA
# =====================================================

@st.cache_data
def load_data(file_path):
    df = pd.read_csv(file_path)

    df.columns = [
        str(col).strip().lower().replace(" ", "_")
        for col in df.columns
    ]

    if "province" in df.columns:
        df["province"] = df["province"].astype(str).str.strip()

    if "region_group" in df.columns:
        df["region_group"] = df["region_group"].astype(str).str.strip()

    for col in df.columns:
        if col not in ["province", "region_group"]:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    if {"province", "year"}.issubset(df.columns):
        df = df.drop_duplicates(
            subset=["province", "year"]
        )
    else:
        df = df.drop_duplicates()

    return df.reset_index(drop=True)


if not DATA_PATH.exists():
    st.error(
        "Dataset tidak ditemukan. "
        "Pastikan file CSV berada di folder yang sama dengan app.py."
    )
    st.stop()

df = load_data(DATA_PATH)


# =====================================================
# 4. SIDEBAR NAVIGASI
# =====================================================

with st.sidebar:

    st.markdown(
        '<div class="brand">NUSA<span>.</span>INSIGHT</div>',
        unsafe_allow_html=True
    )

    st.caption("INDONESIA DATA EXPLORER")

    st.markdown("---")

    menu = st.radio(
        "NAVIGASI",
        [
            "Overview",
            "Kemiskinan",
            "Pengangguran",
            "Ekonomi",
            "Pembangunan Manusia",
            "Perbandingan Provinsi",
            "Analisis Korelasi",
            "Data Management"
        ]
    )

    st.markdown("---")

    st.markdown("### Filter Wilayah")

    if "region_group" in df.columns:
        regions = sorted(
            df["region_group"].dropna().unique().tolist()
        )

        selected_regions = st.multiselect(
            "Kelompok wilayah",
            regions,
            default=regions
        )
    else:
        selected_regions = []

    if "province" in df.columns:
        provinces = sorted(
            df["province"].dropna().unique().tolist()
        )

        selected_provinces = st.multiselect(
            "Provinsi",
            provinces,
            default=provinces
        )
    else:
        selected_provinces = []


# =====================================================
# 5. FILTER DATA
# =====================================================

filtered = df.copy()

if selected_regions and "region_group" in filtered.columns:
    filtered = filtered[
        filtered["region_group"].isin(selected_regions)
    ]

if selected_provinces and "province" in filtered.columns:
    filtered = filtered[
        filtered["province"].isin(selected_provinces)
    ]

if filtered.empty:
    st.warning("Tidak ada data yang sesuai dengan filter.")
    st.stop()


# =====================================================
# 6. KOMPONEN KARTU STATISTIK
# =====================================================

def metric_card(title, value, note):
    st.markdown(f"""
    <div class="metric-card">
        <div class="metric-label">{title}</div>
        <div class="metric-value">{value}</div>
        <div class="metric-note">{note}</div>
    </div>
    """, unsafe_allow_html=True)


def mean_value(column):
    if column not in filtered.columns:
        return None

    values = filtered[column].dropna()

    if values.empty:
        return None

    return values.mean()


# =====================================================
# 7. KOMPONEN JUDUL
# =====================================================

def section_title(title, subtitle):
    st.markdown(
        f'<div class="section-title">{title}</div>'
        f'<div class="section-subtitle">{subtitle}</div>',
        unsafe_allow_html=True
    )


# =====================================================
# 8. HALAMAN OVERVIEW
# =====================================================

if menu == "Overview":

    st.markdown(
        '<div class="eyebrow">INDONESIA · SOCIOECONOMIC INTELLIGENCE</div>',
        unsafe_allow_html=True
    )

    st.title("Overview")

    # Gambar header
    if IMAGE_PATH.exists():
        import base64

        encoded = base64.b64encode(
            IMAGE_PATH.read_bytes()
        ).decode()

        hero_background = (
            f"linear-gradient(90deg, rgba(12,30,49,.94), "
            f"rgba(12,30,49,.42)), "
            f"url('data:image/jpeg;base64,{encoded}')"
        )
    else:
        hero_background = (
            "linear-gradient(120deg,#12243A,#276A73)"
        )

    st.markdown(f"""
    <div class="hero" style="background-image:{hero_background};">
        <div class="eyebrow" style="color:#80DED0;">
            SOCIOECONOMIC SNAPSHOT
        </div>
        <h2>Memahami Indonesia<br>melalui data.</h2>
        <p>
            Jelajahi gambaran kemiskinan, pengangguran,
            ekonomi, dan pembangunan manusia di berbagai
            provinsi Indonesia.
        </p>
    </div>
    """, unsafe_allow_html=True)

    section_title(
        "Ringkasan indikator utama",
        "Gambaran kondisi sosial ekonomi dari provinsi yang dipilih."
    )

    # Menghitung indikator
    total_population = (
        filtered["population"].sum()
        if "population" in filtered.columns
        else None
    )

    poverty = mean_value("poverty_rate")
    unemployment = mean_value("unemployment_rate")
    hdi = mean_value("human_development_index")

    # Empat kartu statistik
    col1, col2, col3, col4 = st.columns(4)

    with col1:
        metric_card(
            "Jumlah Penduduk",
            f"{total_population:,.0f}" if total_population is not None else "—",
            "Total penduduk provinsi terpilih"
        )

    with col2:
        metric_card(
            "Rata-rata Kemiskinan",
            f"{poverty:.2f}%" if poverty is not None else "—",
            "Rata-rata antarprovinsi"
        )

    with col3:
        metric_card(
            "Rata-rata Pengangguran",
            f"{unemployment:.2f}%" if unemployment is not None else "—",
            "Rata-rata antarprovinsi"
        )

    with col4:
        metric_card(
            "Rata-rata IPM",
            f"{hdi:.2f}" if hdi is not None else "—",
            "Indeks pembangunan manusia"
        )

    # Grafik utama
    left, right = st.columns([1.2, 0.8], gap="large")

    with left:

        section_title(
            "Kemiskinan antarprovinsi",
            "Perbandingan tingkat kemiskinan pada data terpilih."
        )

        if {"province", "poverty_rate"}.issubset(filtered.columns):

            chart_data = (
                filtered[["province", "poverty_rate"]]
                .dropna()
                .sort_values("poverty_rate", ascending=False)
                .head(10)
                .sort_values("poverty_rate")
            )

            if not chart_data.empty:

                fig = px.bar(
                    chart_data,
                    x="poverty_rate",
                    y="province",
                    orientation="h",
                    text="poverty_rate",
                    color="poverty_rate",
                    color_continuous_scale=["#B9E5DF", "#168B83"],
                    title="10 provinsi dengan tingkat kemiskinan tertinggi"
                )

                fig.update_traces(
                    texttemplate="%{text:.2f}%",
                    textposition="outside",
                    cliponaxis=False
                )

                fig.update_layout(
                    template="plotly_white",
                    height=430,
                    coloraxis_showscale=False,
                    xaxis_title="Tingkat kemiskinan (%)",
                    yaxis_title="",
                    margin=dict(l=10, r=35, t=65, b=20)
                )

                st.plotly_chart(
                    fig,
                    use_container_width=True
                )
            else:
                st.info("Belum tersedia nilai kemiskinan.")

    with right:

        section_title(
            "Komposisi wilayah",
            "Jumlah provinsi berdasarkan kelompok wilayah."
        )

        if "region_group" in filtered.columns:

            region_data = (
                filtered["region_group"]
                .value_counts()
                .reset_index()
            )

            region_data.columns = [
                "Wilayah",
                "Jumlah Provinsi"
            ]

            fig = px.pie(
                region_data,
                names="Wilayah",
                values="Jumlah Provinsi",
                hole=0.65,
                title="Distribusi provinsi"
            )

            fig.update_traces(
                textposition="inside",
                textinfo="percent+label"
            )

            fig.update_layout(
                template="plotly_white",
                height=430,
                margin=dict(l=10, r=10, t=65, b=10),
                legend_title=""
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )

    # Grafik pengangguran
    section_title(
        "Perbandingan tingkat pengangguran",
        "Sepuluh provinsi dengan tingkat pengangguran tertinggi."
    )

    if {"province", "unemployment_rate"}.issubset(filtered.columns):

        unemployment_data = (
            filtered[["province", "unemployment_rate"]]
            .dropna()
            .sort_values("unemployment_rate", ascending=False)
            .head(10)
            .sort_values("unemployment_rate")
        )

        if not unemployment_data.empty:

            fig = px.bar(
                unemployment_data,
                x="unemployment_rate",
                y="province",
                orientation="h",
                text="unemployment_rate",
                color_discrete_sequence=["#4667A9"],
                title="Tingkat pengangguran antarprovinsi"
            )

            fig.update_traces(
                texttemplate="%{text:.2f}%",
                textposition="outside",
                cliponaxis=False
            )

            fig.update_layout(
                template="plotly_white",
                height=430,
                xaxis_title="Tingkat pengangguran (%)",
                yaxis_title="",
                margin=dict(l=10, r=35, t=60, b=20)
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )


# =====================================================
# 9. HALAMAN KEMISKINAN
# =====================================================

elif menu == "Kemiskinan":

    st.title("Analisis Kemiskinan")

    section_title(
        "Kondisi kemiskinan antarprovinsi",
        "Lihat perbedaan tingkat kemiskinan di setiap provinsi."
    )

    if {"province", "poverty_rate"}.issubset(filtered.columns):

        data = (
            filtered[["province", "poverty_rate"]]
            .dropna()
            .sort_values("poverty_rate", ascending=False)
        )

        fig = px.bar(
            data,
            x="province",
            y="poverty_rate",
            color="poverty_rate",
            color_continuous_scale="Tealgrn",
            title="Tingkat kemiskinan setiap provinsi"
        )

        fig.update_layout(
            template="plotly_white",
            height=520,
            xaxis_tickangle=-45,
            xaxis_title="Provinsi",
            yaxis_title="Tingkat kemiskinan (%)"
        )

        st.plotly_chart(fig, use_container_width=True)

        st.dataframe(
            data,
            use_container_width=True,
            hide_index=True
        )
    else:
        st.warning("Kolom province atau poverty_rate tidak tersedia.")


# =====================================================
# 10. HALAMAN PENGANGGURAN
# =====================================================

elif menu == "Pengangguran":

    st.title("Analisis Pengangguran")

    section_title(
        "Tingkat pengangguran terbuka",
        "Perbandingan tingkat pengangguran antarprovinsi."
    )

    if {"province", "unemployment_rate"}.issubset(filtered.columns):

        data = (
            filtered[["province", "unemployment_rate"]]
            .dropna()
            .sort_values("unemployment_rate", ascending=False)
        )

        fig = px.bar(
            data,
            x="province",
            y="unemployment_rate",
            color="unemployment_rate",
            color_continuous_scale="Blues",
            title="Tingkat pengangguran setiap provinsi"
        )

        fig.update_layout(
            template="plotly_white",
            height=520,
            xaxis_tickangle=-45,
            xaxis_title="Provinsi",
            yaxis_title="Tingkat pengangguran (%)"
        )

        st.plotly_chart(fig, use_container_width=True)

        st.dataframe(
            data,
            use_container_width=True,
            hide_index=True
        )
    else:
        st.warning("Kolom pengangguran tidak tersedia.")


# =====================================================
# 11. HALAMAN EKONOMI
# =====================================================

elif menu == "Ekonomi":

    st.title("Analisis Ekonomi")

    section_title(
        "Indikator ekonomi daerah",
        "Eksplorasi PDRB per kapita, upah minimum, dan pengeluaran."
    )

    columns = [
        c for c in [
            "gdp_per_capita",
            "minimum_wage",
            "expenditure_per_capita"
        ]
        if c in filtered.columns and filtered[c].notna().any()
    ]

    if columns:

        metric = st.selectbox(
            "Pilih indikator ekonomi",
            columns,
            format_func=lambda x: x.replace("_", " ").title()
        )

        data = filtered[["province", metric]].dropna()

        data = data.sort_values(metric, ascending=False)

        fig = px.bar(
            data,
            x="province",
            y=metric,
            color=metric,
            color_continuous_scale="Teal",
            title=metric.replace("_", " ").title()
        )

        fig.update_layout(
            template="plotly_white",
            height=500,
            xaxis_tickangle=-45
        )

        st.plotly_chart(fig, use_container_width=True)

        st.dataframe(data, use_container_width=True, hide_index=True)

    else:
        st.info("Indikator ekonomi tidak tersedia.")


# =====================================================
# 12. PEMBANGUNAN MANUSIA
# =====================================================

elif menu == "Pembangunan Manusia":

    st.title("Pembangunan Manusia")

    section_title(
        "Indikator pembangunan manusia",
        "Melihat IPM dan rata-rata lama sekolah."
    )

    columns = [
        c for c in [
            "human_development_index",
            "average_years_of_schooling",
            "life_expectancy"
        ]
        if c in filtered.columns and filtered[c].notna().any()
    ]

    if columns:

        metric = st.selectbox(
            "Pilih indikator",
            columns,
            format_func=lambda x: x.replace("_", " ").title()
        )

        data = filtered[["province", metric]].dropna()

        data = data.sort_values(metric, ascending=False)

        fig = px.bar(
            data,
            x="province",
            y=metric,
            color=metric,
            color_continuous_scale="Tealgrn",
            title=metric.replace("_", " ").title()
        )

        fig.update_layout(
            template="plotly_white",
            height=500,
            xaxis_tickangle=-45
        )

        st.plotly_chart(fig, use_container_width=True)

        st.dataframe(data, use_container_width=True, hide_index=True)

    else:
        st.info("Data pembangunan manusia belum tersedia.")


# =====================================================
# 13. PERBANDINGAN PROVINSI
# =====================================================

elif menu == "Perbandingan Provinsi":

    st.title("Perbandingan Provinsi")

    section_title(
        "Bandingkan indikator antarprovinsi",
        "Pilih indikator untuk melihat urutan nilai provinsi."
    )

    numeric_columns = [
        c for c in [
            "poverty_rate",
            "unemployment_rate",
            "human_development_index",
            "gdp_per_capita",
            "minimum_wage",
            "average_years_of_schooling"
        ]
        if c in filtered.columns and filtered[c].notna().any()
    ]

    if numeric_columns:

        metric = st.selectbox(
            "Indikator",
            numeric_columns,
            format_func=lambda x: x.replace("_", " ").title()
        )

        ascending = st.checkbox(
            "Urutkan dari nilai terendah"
        )

        data = (
            filtered[["province", metric]]
            .dropna()
            .sort_values(metric, ascending=ascending)
        )

        fig = px.bar(
            data,
            x=metric,
            y="province",
            orientation="h",
            color=metric,
            color_continuous_scale="Tealgrn",
            title=metric.replace("_", " ").title()
        )

        fig.update_layout(
            template="plotly_white",
            height=max(400, len(data) * 25),
            yaxis_title="",
            xaxis_title=metric.replace("_", " ").title()
        )

        st.plotly_chart(fig, use_container_width=True)

        st.dataframe(data, use_container_width=True, hide_index=True)


# =====================================================
# 14. ANALISIS KORELASI
# =====================================================

elif menu == "Analisis Korelasi":

    st.title("Analisis Korelasi")

    section_title(
        "Hubungan antarindikator",
        "Mengeksplorasi hubungan statistik antarvariabel numerik."
    )

    numeric = filtered.select_dtypes(include=np.number)

    numeric = numeric.dropna(axis=1, how="all")

    numeric = numeric.loc[
        :, numeric.nunique(dropna=True) > 1
    ]

    if numeric.shape[1] >= 2:

        corr = numeric.corr()

        fig = px.imshow(
            corr,
            text_auto=".2f",
            color_continuous_scale="RdBu_r",
            zmin=-1,
            zmax=1,
            title="Matriks korelasi"
        )

        fig.update_layout(
            template="plotly_white",
            height=600
        )

        st.plotly_chart(fig, use_container_width=True)

        st.info(
            "Korelasi menunjukkan hubungan statistik, "
            "bukan bukti bahwa satu indikator menyebabkan indikator lain."
        )

    else:
        st.warning("Data numerik belum cukup untuk analisis korelasi.")


# =====================================================
# 15. DATA MANAGEMENT
# =====================================================

elif menu == "Data Management":

    st.title("Data Management")

    section_title(
        "Informasi dataset",
        "Periksa data yang digunakan dalam dashboard."
    )

    col1, col2, col3 = st.columns(3)

    with col1:
        metric_card(
            "Total Baris",
            f"{len(df):,}",
            "Jumlah observasi"
        )

    with col2:
        metric_card(
            "Total Kolom",
            f"{len(df.columns):,}",
            "Jumlah variabel"
        )

    with col3:
        metric_card(
            "Data Duplikat",
            f"{df.duplicated().sum():,}",
            "Baris identik"
        )

    st.markdown("### Pratinjau Dataset")

    st.dataframe(
        df,
        use_container_width=True,
        hide_index=True
    )

    st.markdown("### Pemeriksaan Data Kosong")

    missing = pd.DataFrame({
        "Nama Kolom": df.columns,
        "Jumlah Kosong": df.isna().sum().values,
        "Persentase Kosong": (
            df.isna().mean().values * 100
        ).round(2)
    })

    st.dataframe(
        missing,
        use_container_width=True,
        hide_index=True
    )

    csv = df.to_csv(index=False).encode("utf-8-sig")

    st.download_button(
        "Unduh Dataset CSV",
        data=csv,
        file_name="indonesia_socioeconomic_cleaned.csv",
        mime="text/csv"
    )


# =====================================================
# 16. FOOTER
# =====================================================

st.markdown("""
<div class="footer">
    NUSA INSIGHT · INDONESIA SOCIOECONOMIC DASHBOARD
    <br>
    Dashboard eksplorasi data sosial ekonomi Indonesia.
</div>
""", unsafe_allow_html=True)
