// ==========================================================================
// STICKER GALLERY HUB & CÁC MẪU STICKER (TGDD / ĐMX):
//   Nhóm Bát Giác:
//     - giasoc     : Giá Sốc (00K)
//     - gachgia    : Gạch Giá dưới 1 triệu (000.000Đ gạch ngang + 000.000Đ đậm)
//     - gachgia1m  : Gạch Giá lớn hơn 1 triệu (00.000.000Đ condensed gạch ngang + đậm)
//     - giamsoc    : Giảm Sốc phần trăm (-00% với dấu % căn đáy)
//   Nhóm Ngày Sale Sập Sàn (Chữ nhật A4/A5/A6):
//     - event10    : Event 10% (dọc — Giảm Thêm 10%)
//     - event5     : Event 5% (dọc — Giảm Thêm 5%)
//     - donggia    : Đồng Giá (ngang — 00.000Đ)
//     - salegiasoc : Giá Sốc (ngang — 0.000.000Đ với đuôi .000Đ nhỏ căn đáy)
// Hoàn toàn độc lập với sticker.js (không sửa bất kỳ dòng code cũ nào!).
// ==========================================================================

(function () {
  'use strict';

  const GS_FRAME_URL = 'assets/sticker-giasoc-frame-bw.png?v=20261220_v1';
  const GS_BRANDBAR_URL = 'assets/sticker-giasoc-brandbar-bw.png?v=20261220_v1';
  const GS_CIRCLE_EMBLEM_URL = 'assets/sticker-circle-emblem-bw.png?v=20261221_v1';
  const GS_RUNNINGMAN_URL = 'assets/sticker-runningman-bw.png?v=20261221_v1';
  const GS_TRANGTRI_URL = 'assets/sticker-trangtri-bw.png?v=20261222_v1';
  const GS_XUAN_URL = 'assets/sticker-xuan-bw.png?v=20261222_v1';
  const GS_TRON_URL = 'assets/sticker-tron-bw.png?v=20261222_v1';
  const GS_TRON_FRAME_URL = 'assets/sticker-tron-frame-bw.png?v=20261222_v1';
  const GS_TET_FRAME_URL = 'assets/sticker-tet-frame-bw.png?v=20261220_v7';
  const GS_THIENAN_DIGITS_URL = 'assets/sticker-thienan-digits.png?v=20261220_v6';
  const GS_THIENAN_DIGIT_ATLAS = {
    '0': { x: 12, y: 12, w: 259, h: 380 },
    '1': { x: 283, y: 12, w: 216, h: 380 },
    '2': { x: 511, y: 12, w: 276, h: 380 },
    '3': { x: 799, y: 12, w: 265, h: 380 },
    '4': { x: 1076, y: 12, w: 286, h: 380 },
    '5': { x: 1374, y: 12, w: 270, h: 380 },
    '6': { x: 1656, y: 12, w: 253, h: 380 },
    '7': { x: 1921, y: 12, w: 265, h: 380 },
    '8': { x: 2198, y: 12, w: 215, h: 380 },
    '9': { x: 2425, y: 12, w: 256, h: 380 }
  };
  const GS_CALLIG_FONTS = {
    original: {
      label: 'Ảnh tách gốc chữ Xuân',
      family: 'Fz DucThuy ThuPhap',
      useDigitAtlas: false,
      fallbackFamily: 'UTM Ong Do Gia',
      fallbackPattern: /([%.,/+\-!?():&#@*=$₫'"•]+)/,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.14
    },
    ducthuy: {
      label: 'Đức Thủy Thư Pháp',
      family: 'Fz DucThuy ThuPhap',
      useDigitAtlas: false,
      fallbackFamily: 'UTM Ong Do Gia',
      fallbackPattern: /([%.,/+\-!?():&#@*=$₫'"•]+)/,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.14
    },
    thienan: {
      label: 'UTM Thư Pháp Thiên Ân',
      family: 'UTM ThuPhap Thien An',
      useDigitAtlas: true,
      fallbackFamily: 'UTM Ong Do Gia',
      fallbackPattern: /([%.,/+\-!?():&#@*=$₫'"•]+)/,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.15
    },
    ongdogia: {
      label: 'UTM Ông Đồ Già',
      family: 'UTM Ong Do Gia',
      useDigitAtlas: false,
      fallbackFamily: null,
      fallbackPattern: null,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.18
    },
    ongdotre: {
      label: 'UTM Ông Đồ Trẻ',
      family: 'UTM Ong Do Tre',
      useDigitAtlas: false,
      fallbackFamily: null,
      fallbackPattern: null,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.18
    }
  };

  const GS_A4_W_MM = 210;
  const GS_A4_H_MM = 297;
  const GS_A4_W_PX = 793.7;
  const GS_A4_H_PX = 1122.5;
  const GS_CANVAS_SIZE = 2000;
  const GS_OCT_RADIUS = 980;
  const GS_RECT_PORTRAIT_W = 1414;
  const GS_RECT_PORTRAIT_H = 2000;
  const GS_RECT_LANDSCAPE_W = 2000;
  const GS_RECT_LANDSCAPE_H = 1414;
  const GS_BADGE_W = 1480;
  const GS_BADGE_H = 440;
  const GS_CARD7X10_W = 1400;
  const GS_CARD7X10_H = 2000;

  const GS_LAYOUT_SPECS = {
    1: { cols: 1, rows: 1, defaultSizeMm: 194, minMm: 120, maxMm: 196, colGapMm: 0, rowGapMm: 0, subLabel: 'Khổ lớn 194 mm' },
    2: { cols: 1, rows: 2, defaultSizeMm: 138, minMm: 90, maxMm: 140, colGapMm: 0, rowGapMm: 3, subLabel: 'Xếp dọc 138 mm' },
    4: { cols: 2, rows: 2, defaultSizeMm: 94, minMm: 65, maxMm: 96, colGapMm: 4, rowGapMm: 8, subLabel: 'Lưới 2×2 • 94 mm' },
    6: { cols: 2, rows: 3, defaultSizeMm: 90, minMm: 60, maxMm: 91, colGapMm: 4, rowGapMm: 4, subLabel: 'Lưới 2×3 • 90 mm' }
  };

  // Bố cục chuẩn vùng in A4 đứng (chừa lề an toàn ≥ 7mm kể cả viền cắt nét đứt 2mm) cho mẫu chữ nhật đứng (1414×2000)
  const GS_RECT_PORTRAIT_LAYOUTS = {
    1: { cols: 1, rows: 1, slotW: 192, slotH: 272, rotate90: false, colGapMm: 0, rowGapMm: 0, subLabel: 'Khổ A4 • 192×272 mm' },
    2: { cols: 1, rows: 2, slotW: 190, slotH: 134, rotate90: true, colGapMm: 0, rowGapMm: 6, subLabel: 'Khổ A5 • 134×190 mm' },
    4: { cols: 2, rows: 2, slotW: 92, slotH: 130, rotate90: false, colGapMm: 6, rowGapMm: 6, subLabel: 'Khổ A6 • 92×130 mm' },
    6: { cols: 2, rows: 3, slotW: 62, slotH: 88, rotate90: false, colGapMm: 8, rowGapMm: 6, subLabel: 'Lưới 2×3 • 62×88 mm' }
  };

  // Bố cục chuẩn vùng in A4 đứng cho mẫu chữ nhật ngang (2000×1414)
  const GS_RECT_LANDSCAPE_LAYOUTS = {
    1: { cols: 1, rows: 1, slotW: 192, slotH: 272, rotate90: true, colGapMm: 0, rowGapMm: 0, subLabel: 'Khổ A4 • 272×192 mm' },
    2: { cols: 1, rows: 2, slotW: 190, slotH: 134, rotate90: false, colGapMm: 0, rowGapMm: 6, subLabel: 'Khổ A5 • 190×134 mm' },
    4: { cols: 2, rows: 2, slotW: 92, slotH: 130, rotate90: true, colGapMm: 6, rowGapMm: 6, subLabel: 'Khổ A6 • 130×92 mm' },
    6: { cols: 2, rows: 3, slotW: 92, slotH: 65, rotate90: false, colGapMm: 6, rowGapMm: 6, subLabel: 'Lưới 2×3 • 92×65 mm' }
  };

  // Bố cục xoay ngang khổ giấy A4 ngang (297×210 mm) cho các mẫu chữ nhật ngang (1 cái / 4 cái hiển thị xuôi chiều dễ nhìn, không phải nghiêng đầu)
  const GS_RECT_LANDSCAPE_UPRIGHT_LAYOUTS = {
    1: { cols: 1, rows: 1, slotW: 272, slotH: 192, rotate90: false, pageLandscape: true, colGapMm: 0, rowGapMm: 0, subLabel: 'A4 ngang • 272×192 mm' },
    2: { cols: 1, rows: 2, slotW: 190, slotH: 134, rotate90: false, pageLandscape: false, colGapMm: 0, rowGapMm: 6, subLabel: 'Khổ A5 • 190×134 mm' },
    4: { cols: 2, rows: 2, slotW: 130, slotH: 92, rotate90: false, pageLandscape: true, colGapMm: 6, rowGapMm: 6, subLabel: 'A4 ngang • 130×92 mm' },
    6: { cols: 2, rows: 3, slotW: 92, slotH: 65, rotate90: false, pageLandscape: false, colGapMm: 6, rowGapMm: 6, subLabel: 'Lưới 2×3 • 92×65 mm' }
  };

  // Bố cục chuẩn kích thước thực bảng tên cài áo (Mẫu Mới Nhỏ — 7.4×2.2 cm = 74×22 mm) căn từ đầu trang A4 đứng, dàn đều toàn trang (tối đa 20 thẻ = 2×10)
  const GS_BADGE_LAYOUTS = {
    6: { cols: 2, rows: 3, slotW: 74, slotH: 22, rotate90: false, topMarginMm: 11.5, colGapMm: 14, rowGapMm: 6, subLabel: '6 thẻ • 7.4×2.2 cm' },
    12: { cols: 2, rows: 6, slotW: 74, slotH: 22, rotate90: false, topMarginMm: 11.5, colGapMm: 14, rowGapMm: 6, subLabel: '12 thẻ • 7.4×2.2 cm' },
    20: { cols: 2, rows: 10, slotW: 74, slotH: 22, rotate90: false, topMarginMm: 11.5, colGapMm: 14, rowGapMm: 6, subLabel: '20 thẻ • Đầy A4' }
  };

  // Bố cục chuẩn cho mẫu ĐIỆN THOẠI & STICKER MLN:
  //   - 1 cái / A4 (STICKER MLN): khổ giấy A4 đứng (210×297 mm), 1 sticker vừa trang A4 (191×273 mm, lề an toàn ≥ 7.5 mm)
  //   - 6 cái / A4 (ĐIỆN THOẠI): khổ giấy A4 ngang (297×210 mm), lưới 3×2 chuẩn tỷ lệ 7:10 (66×94 mm, khung cắt 70×98 mm, lề an toàn 7 mm không tràn sang trang 2)
  const GS_CARD7X10_LAYOUTS = {
    1: { cols: 1, rows: 1, slotW: 191, slotH: 273, rotate90: false, pageLandscape: false, colGapMm: 0, rowGapMm: 0, subLabel: 'A4 đứng • 191×273 mm' },
    6: { cols: 3, rows: 2, slotW: 66, slotH: 94, rotate90: false, pageLandscape: true, colGapMm: 8, rowGapMm: 4, subLabel: 'A4 ngang • 66×94 mm' }
  };

  // Bố cục chuẩn cho mẫu GIỜ VÀNG GIÁ SỐC (1414×2000 đứng):
  //   - 2 sticker A5 / A4: khổ A4 ngang (297×210 mm), 2 sticker A5 đứng xếp cạnh nhau xuôi chiều dễ nhìn (134×190 mm, lề an toàn ≥ 8 mm)
  //   - 1 sticker A4 đứng: khổ A4 đứng (210×297 mm), 1 sticker vừa trang A4 (192×272 mm, lề an toàn ≥ 7 mm)
  const GS_GIOVANG_LAYOUTS = {
    1: { cols: 1, rows: 1, slotW: 192, slotH: 272, rotate90: false, pageLandscape: false, colGapMm: 0, rowGapMm: 0, titleLabel: '1 sticker A4 đứng', subLabel: 'Khổ A4 • 192×272 mm' },
    2: { cols: 2, rows: 1, slotW: 134, slotH: 190, rotate90: false, pageLandscape: true, colGapMm: 6, rowGapMm: 0, titleLabel: '2 sticker A5 / A4', subLabel: 'A4 ngang • 134×190 mm' }
  };

  // Bố cục chuẩn cho mẫu TRANG TRÍ (hình vuông nền trong suốt, giữ lề an toàn ≥ 7 mm gồm cả viền cắt 2 mm trên A4 đứng)
  const GS_DECOR_LAYOUTS = {
    1: { cols: 1, rows: 1, slotW: 192, slotH: 192, rotate90: false, colGapMm: 0, rowGapMm: 0, subLabel: '1 hình • 192×192 mm' },
    2: { cols: 1, rows: 2, slotW: 136, slotH: 136, rotate90: false, colGapMm: 0, rowGapMm: 6, subLabel: '2 hình • 136×136 mm' },
    4: { cols: 2, rows: 2, slotW: 92, slotH: 92, rotate90: false, colGapMm: 6, rowGapMm: 8, subLabel: '4 hình • 92×92 mm' },
    6: { cols: 2, rows: 3, slotW: 88, slotH: 88, rotate90: false, colGapMm: 6, rowGapMm: 6, subLabel: '6 hình • 88×88 mm' }
  };

  // Quy chuẩn chung cho tất cả mẫu Sticker hiện tại và mở rộng về sau
  const STICKER_A4_STANDARD = {
    paperWidthMm: 210,
    paperHeightMm: 297,
    safePrintMarginMm: 7.8,
    cutGuideOffsetMm: 2,
    defaultShowCutGuides: true,
    defaultShowTime: false,
    defaultBgMode: 'bw',
    defaultPageCount: 1,
    defaultViewMode: 'a4',
    printButtonLabel: 'IN NGAY',
    uppercasePromoText: true,
    autoFormatPriceDots: true,
    galleryColumnsDesktop: 4,
    hideHeaderActionsAndFirebase: true,
    hidePreviewToolbarAndCrumb: true,
    hideSidebarMetaCards: true,
    octagonLayouts: GS_LAYOUT_SPECS,
    circleLayouts: GS_LAYOUT_SPECS,
    rectPortraitLayouts: GS_RECT_PORTRAIT_LAYOUTS,
    rectLandscapeLayouts: GS_RECT_LANDSCAPE_LAYOUTS,
    rectLandscapeUprightLayouts: GS_RECT_LANDSCAPE_UPRIGHT_LAYOUTS,
    badgeLayouts: GS_BADGE_LAYOUTS,
    card7x10Layouts: GS_CARD7X10_LAYOUTS,
    gioVangLayouts: GS_GIOVANG_LAYOUTS,
    decorLayouts: GS_DECOR_LAYOUTS,
    diamondLayouts: {
      1: { defaultSizeMm: 192, gapMm: 0 },
      2: { defaultSizeMm: 136, gapMm: 5 }
    }
  };

  const OCT_HEADING_PRESETS = ['GIÁ SỐC', 'XẢ KHO', 'GIỜ VÀNG', 'GIẢM SỐC', 'FLASH SALE', 'HOT DEAL'];
  const SALE_HEADING_PRESETS = ['ĐỒNG GIÁ', 'GIÁ SỐC', 'XẢ KHO', 'GIẢM SỐC', 'FLASH SALE'];
  const TRACHAM_HEADING_PRESETS = ['TRẢ CHẬM', 'TRẢ GÓP', 'ƯU ĐÃI'];
  const LAPTOP_KM4_HEADING_PRESETS = ['KHUYẾN MÃI CHÍNH', 'ƯU ĐÃI LAPTOP', 'LAPTOP GIÁ SỐC', 'MUA LAPTOP NGAY', 'KHUYẾN MÃI ĐẶC QUYỀN'];

  const GS_VARIANTS = {
    giasoc: {
      id: 'giasoc',
      shape: 'octagon',
      storageKey: 'phanca_giasoc_sticker_config_v5',
      filePrefix: 'GiaSoc',
      crumbTitle: 'Sticker Giá Sốc',
      panelTitle: 'STICKER GIÁ SỐC — IN A4 ĐỨNG',
      panelSub: 'Khung bát giác viền đen đôi + Logo TGDD & ĐMX chuẩn 100% ảnh mẫu',
      hasOldPrice: false,
      priceStyle: 'avo',
      defaultPerPage: 2,
      defaultHeading: 'GIÁ SỐC',
      defaultOldPrice: '',
      defaultPrice: '00K',
      headingLabel: 'Tiêu đề nổi bật:',
      headingPresets: OCT_HEADING_PRESETS,
      priceLabel: 'Mức giá sốc (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: 99K, 199K, 490K, 1.990K...',
      pricePresets: ['00K', '99K', '199K', '299K', '490K', '990K', '-50%']
    },
    gachgia: {
      id: 'gachgia',
      shape: 'octagon',
      storageKey: 'phanca_gachgia_sticker_config_v4',
      filePrefix: 'GachGia',
      crumbTitle: 'Gạch Giá',
      panelTitle: 'STICKER GẠCH GIÁ — IN A4 ĐỨNG',
      panelSub: 'Mẫu gạch giá gốc & giá giảm nổi bật dưới 1 triệu',
      hasOldPrice: true,
      priceStyle: 'strike_avo',
      defaultPerPage: 2,
      defaultHeading: 'GIẢM SỐC',
      defaultOldPrice: '000.000Đ',
      defaultPrice: '000.000Đ',
      headingLabel: 'Tiêu đề nổi bật:',
      headingPresets: OCT_HEADING_PRESETS,
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 690.000Đ, 990.000Đ...',
      priceLabel: 'Giá giảm (in đậm bên dưới):',
      pricePlaceholder: 'VD: 390.000Đ, 490.000Đ...',
      pricePresets: ['000.000Đ', '290.000Đ', '490.000Đ', '690.000Đ', '890.000Đ']
    },
    gachgia1m: {
      id: 'gachgia1m',
      shape: 'octagon',
      storageKey: 'phanca_gachgia1m_sticker_config_v4',
      filePrefix: 'GachGia_Tren1Trieu',
      crumbTitle: 'Gạch Giá (> 1 Triệu)',
      panelTitle: 'GẠCH GIÁ (> 1 TRIỆU) — IN A4 ĐỨNG',
      panelSub: 'Mẫu gạch giá chữ cao gọn chuyên dụng cho giá từ 1 triệu trở lên',
      hasOldPrice: true,
      priceStyle: 'strike_condensed',
      defaultPerPage: 2,
      defaultHeading: 'GIẢM SỐC',
      defaultOldPrice: '00.000.000Đ',
      defaultPrice: '00.000.000Đ',
      headingLabel: 'Tiêu đề nổi bật:',
      headingPresets: OCT_HEADING_PRESETS,
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 5.490.000Đ, 14.990.000Đ...',
      priceLabel: 'Giá giảm (in đậm bên dưới):',
      pricePlaceholder: 'VD: 3.490.000Đ, 10.990.000Đ...',
      pricePresets: ['00.000.000Đ', '2.990.000Đ', '5.490.000Đ', '10.990.000Đ']
    },
    giamsoc: {
      id: 'giamsoc',
      shape: 'octagon',
      storageKey: 'phanca_giamsoc_sticker_config_v4',
      filePrefix: 'GiamSoc_PhanTram',
      crumbTitle: 'Giảm Sốc %',
      panelTitle: 'STICKER GIẢM SỐC % — IN A4 ĐỨNG',
      panelSub: 'Mẫu phần trăm giảm sốc cỡ đại chuẩn 100% ảnh mẫu',
      hasOldPrice: false,
      priceStyle: 'percent',
      defaultPerPage: 2,
      defaultHeading: 'GIẢM SỐC',
      defaultOldPrice: '',
      defaultPrice: '-00%',
      headingLabel: 'Tiêu đề nổi bật:',
      headingPresets: OCT_HEADING_PRESETS,
      priceLabel: 'Mức giảm phần trăm (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: -10%, -20%, -30%, -50%...',
      pricePresets: ['-00%', '-10%', '-20%', '-30%', '-40%', '-50%']
    },
    event10: {
      id: 'event10',
      shape: 'rect_portrait',
      storageKey: 'phanca_event10_sticker_config_v1',
      filePrefix: 'Event_10',
      crumbTitle: 'Event 10%',
      panelTitle: 'EVENT 10% — NGÀY SALE SẬP SÀN',
      panelSub: 'Mẫu Event giảm thêm 10% dọc chuẩn khổ A4/A5/A6',
      hasOldPrice: false,
      priceStyle: 'event_percent',
      defaultPerPage: 1,
      defaultEventTitle: 'NGÀY SALE\nSẬP SÀN',
      defaultDateBanner: 'DUY NHẤT 0 NGÀY TỪ 00/00 - 00/00',
      defaultCategory: 'TÊN NGÀNH HÀNG',
      defaultPromoLabel: 'GIẢM\nTHÊM',
      defaultHeading: 'EVENT 10%',
      defaultOldPrice: '',
      defaultPrice: '10%',
      defaultFootnote: 'TRỪ 1 SỐ SẢN PHẨM ĐÃ CÓ KHUYẾN MÃI GIẢM SỐC',
      eventTitleLabel: 'Tiêu đề sự kiện (Enter để xuống dòng):',
      priceLabel: 'Mức giảm phần trăm (hiển thị cỡ đại):',
      pricePlaceholder: 'VD: 10%, 15%, 20%, 30%...',
      pricePresets: ['5%', '10%', '15%', '20%', '30%', '50%']
    },
    event5: {
      id: 'event5',
      shape: 'rect_portrait',
      storageKey: 'phanca_event5_sticker_config_v1',
      filePrefix: 'Event_5',
      crumbTitle: 'Event 5%',
      panelTitle: 'EVENT 5% — NGÀY SALE SẬP SÀN',
      panelSub: 'Mẫu Event giảm thêm 5% dọc chuẩn khổ A4/A5/A6',
      hasOldPrice: false,
      priceStyle: 'event_percent',
      defaultPerPage: 1,
      defaultEventTitle: 'NGÀY SALE\nSẬP SÀN',
      defaultDateBanner: 'DUY NHẤT 0 NGÀY TỪ 00/00 - 00/00',
      defaultCategory: 'TÊN NGÀNH HÀNG',
      defaultPromoLabel: 'GIẢM\nTHÊM',
      defaultHeading: 'EVENT 5%',
      defaultOldPrice: '',
      defaultPrice: '5%',
      defaultFootnote: 'TRỪ 1 SỐ SẢN PHẨM ĐÃ CÓ KHUYẾN MÃI GIẢM SỐC',
      eventTitleLabel: 'Tiêu đề sự kiện (Enter để xuống dòng):',
      priceLabel: 'Mức giảm phần trăm (hiển thị cỡ đại):',
      pricePlaceholder: 'VD: 5%, 10%, 15%, 20%...',
      pricePresets: ['5%', '10%', '15%', '20%', '30%', '50%']
    },
    giovang: {
      id: 'giovang',
      shape: 'rect_portrait',
      rectStyle: 'giovang',
      allowedLayouts: [1, 2],
      storageKey: 'phanca_giovang_sticker_config_v1',
      filePrefix: 'GioVang_GiaSoc',
      crumbTitle: 'Giờ Vàng Giá Sốc',
      panelTitle: 'GIỜ VÀNG GIÁ SỐC',
      panelSub: '2 sticker A5 / A4 (A4 ngang dễ nhìn) hoặc 1 sticker A4 đứng — nền trong suốt',
      hasOldPrice: true,
      defaultPerPage: 2,
      defaultEventTitle: 'GIỜ VÀNG\nGIÁ SỐC',
      defaultDateBanner: 'TỪ 00/00 ĐẾN 00/00',
      defaultPromoLabel: '0 SUẤT/NGÀY',
      defaultProduct: 'TÊN SẢN PHẨM',
      defaultOldPrice: '00.000.000',
      defaultPrice: '00.000.000',
      eventTitleLabel: 'Tiêu đề lớn (Enter để xuống dòng):',
      dateBannerLabel: 'Dòng thời gian áp dụng (trong khung):',
      promoLabelText: 'Số suất áp dụng (trong khung):',
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 12.990.000, 19.990.000...',
      priceLabel: 'Giá giờ vàng (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: 9.990.000, 14.990.000...',
      pricePresets: ['990.000', '1.990.000', '4.990.000', '9.990.000', '14.990.000']
    },
    donggia: {
      id: 'donggia',
      shape: 'rect_landscape',
      uprightLandscapePage: true,
      storageKey: 'phanca_donggia_sticker_config_v1',
      filePrefix: 'DongGia',
      crumbTitle: 'Đồng Giá',
      panelTitle: 'ĐỒNG GIÁ — NGÀY SALE SẬP SÀN',
      panelSub: 'Mẫu Đồng Giá ngang chuẩn A5/A4/A6 kèm logo TGDD & ĐMX',
      hasOldPrice: false,
      priceStyle: 'sale_flat',
      defaultPerPage: 2,
      defaultEventTitle: 'NGÀY SALE SẬP SÀN',
      defaultHeading: 'ĐỒNG GIÁ',
      defaultOldPrice: '',
      defaultPrice: '00.000Đ',
      eventTitleLabel: 'Tiêu đề sự kiện phía trên:',
      headingLabel: 'Tiêu đề trong khung:',
      headingPresets: SALE_HEADING_PRESETS,
      priceLabel: 'Mức đồng giá (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: 49.000Đ, 99.000Đ, 199.000Đ...',
      pricePresets: ['00.000Đ', '49.000Đ', '99.000Đ', '199.000Đ', '299.000Đ', '499.000Đ']
    },
    salegiasoc: {
      id: 'salegiasoc',
      shape: 'rect_landscape',
      uprightLandscapePage: true,
      storageKey: 'phanca_salegiasoc_sticker_config_v1',
      filePrefix: 'SaleGiaSoc',
      crumbTitle: 'Giá Sốc (Sale Sập Sàn)',
      panelTitle: 'GIÁ SỐC — NGÀY SALE SẬP SÀN',
      panelSub: 'Mẫu Giá Sốc ngang nổi bật số lớn + đuôi .000Đ gọn gàng',
      hasOldPrice: false,
      priceStyle: 'sale_split',
      defaultPerPage: 2,
      defaultEventTitle: 'NGÀY SALE SẬP SÀN',
      defaultHeading: 'GIÁ SỐC',
      defaultOldPrice: '',
      defaultPrice: '0.000.000Đ',
      eventTitleLabel: 'Tiêu đề sự kiện phía trên:',
      headingLabel: 'Tiêu đề trong khung:',
      headingPresets: SALE_HEADING_PRESETS,
      priceLabel: 'Mức giá sốc (tự thu gọn đuôi .000Đ):',
      pricePlaceholder: 'VD: 1.990.000Đ, 2.990.000Đ, 5.490.000Đ...',
      pricePresets: ['0.000.000Đ', '1.990.000Đ', '2.990.000Đ', '4.990.000Đ', '9.990.000Đ']
    },
    hoantien: {
      id: 'hoantien',
      shape: 'circle',
      circleStyle: 'hoantien',
      storageKey: 'phanca_hoantien_sticker_config_v1',
      filePrefix: 'HoanTien',
      crumbTitle: 'Hoàn Tiền',
      panelTitle: 'STICKER HOÀN TIỀN — HÌNH TRÒN A4',
      panelSub: 'Mẫu hình tròn viền 5 sao + logo TGDD/ĐMX chuẩn 100% ảnh mẫu',
      hasOldPrice: false,
      defaultPerPage: 2,
      defaultCircleLine1: 'HOÀN',
      defaultCircleLine2: 'TIỀN',
      defaultCircleSub: 'NẾU NƠI ĐÂU\nRẺ HƠN',
      circleLine1Label: 'Dòng chữ phía trên:',
      circleLine2Label: 'Dòng chữ lớn ở giữa:',
      brandToggleLabel: 'Hiện biểu tượng logo phía trên',
      pricePresets: []
    },
    tracham: {
      id: 'tracham',
      shape: 'circle',
      circleStyle: 'tracham',
      storageKey: 'phanca_tracham_sticker_config_v1',
      filePrefix: 'TraCham',
      crumbTitle: 'Trả Chậm',
      panelTitle: 'STICKER TRẢ CHẬM 0% — HÌNH TRÒN A4',
      panelSub: 'Mẫu hình tròn Trả Chậm Lãi Suất 0% chuẩn 100% ảnh mẫu',
      hasOldPrice: false,
      defaultPerPage: 2,
      defaultHeading: 'TRẢ CHẬM',
      defaultPromoLabel: 'LÃI\nSUẤT',
      defaultPrice: '0%',
      defaultCircleFoot1: 'THỦ TỤC ĐƠN GIẢN',
      defaultCircleFoot2: 'DUYỆT NHANH 3 PHÚT',
      headingLabel: 'Tiêu đề phía trên:',
      headingPresets: TRACHAM_HEADING_PRESETS,
      priceLabel: 'Mức lãi suất / phần trăm:',
      pricePlaceholder: 'VD: 0%, 0.5%, 1%...',
      pricePresets: ['0%', '0.5%', '1%', '10%', '20%'],
      brandToggleLabel: 'Hiện biểu tượng logo phía trên'
    },
    dacquyen: {
      id: 'dacquyen',
      shape: 'circle',
      circleStyle: 'dacquyen',
      storageKey: 'phanca_dacquyen_sticker_config_v1',
      filePrefix: 'DacQuyen',
      crumbTitle: 'Đặc Quyền',
      panelTitle: 'STICKER SẢN PHẨM ĐẶC QUYỀN — HÌNH TRÒN A4',
      panelSub: 'Mẫu hình tròn Sản Phẩm Đặc Quyền Chỉ Có Tại Điện Máy Xanh',
      hasOldPrice: false,
      defaultPerPage: 2,
      defaultCircleLine1: 'SẢN PHẨM',
      defaultCircleLine2: 'ĐẶC',
      defaultCircleLine3: 'QUYỀN',
      defaultCircleFoot1: 'CHỈ CÓ TẠI',
      defaultCircleFoot2: 'ĐIỆN MÁY XANH',
      circleLine1Label: 'Dòng chữ phía trên:',
      circleLine2Label: 'Dòng chữ lớn 1:',
      circleLine3Label: 'Dòng chữ lớn 2:',
      brandToggleLabel: 'Hiện biểu tượng logo phía trên',
      pricePresets: []
    },
    laptophssv: {
      id: 'laptophssv',
      shape: 'rect_landscape',
      rectStyle: 'laptop_hssv',
      rotateDir: -1,
      storageKey: 'phanca_laptophssv_sticker_config_v1',
      filePrefix: 'Laptop_HSSV',
      crumbTitle: 'Laptop Popup A4 HSSV',
      panelTitle: 'LAPTOP POPUP A4 — HSSV',
      panelSub: 'Mẫu 2 ngăn xoay dọc chuẩn khổ giấy A4 đứng 100% ảnh mẫu',
      hasOldPrice: false,
      defaultPerPage: 1,
      defaultLaptopTopTitle: 'TOÀN BỘ LAPTOP\nGIẢM THÊM ĐẾN',
      defaultLaptopTopPrice: '300 K',
      defaultLaptopBotTitle: 'HS-SV GIẢM THÊM ĐẾN',
      defaultPrice: '1.000.000Đ',
      priceLabel: 'Mức giảm ngăn 2 (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: 500.000Đ, 1.000.000Đ, 2.000.000Đ...',
      pricePresets: ['500.000Đ', '1.000.000Đ', '1.500.000Đ', '2.000.000Đ', '3.000.000Đ']
    },
    laptopkm4: {
      id: 'laptopkm4',
      shape: 'rect_landscape',
      rectStyle: 'laptop_km4',
      uprightLandscapePage: true,
      rotateDir: -1,
      storageKey: 'phanca_laptopkm4_sticker_config_v1',
      filePrefix: 'Laptop_4O_KM',
      crumbTitle: 'Laptop 4 Ô KM Chính',
      panelTitle: 'LAPTOP — 4 Ô KHUYẾN MÃI CHÍNH',
      panelSub: 'Tiêu đề lớn phía trên + 4 ô khuyến mãi tuỳ chỉnh độc lập từng ô',
      hasOldPrice: false,
      defaultPerPage: 2,
      defaultHeading: 'KHUYẾN MÃI CHÍNH',
      defaultKmBox1: '100%\nTẶNG KÈM\nMS OFFICE',
      defaultKmBox2: 'TRẢ CHẬM 0%\n0Đ TRẢ TRƯỚC',
      defaultKmBox3: 'HSSV / GV\nGIẢM THÊM\n500K - 1 TRIỆU',
      defaultKmBox4: 'THU CŨ ĐỔI MỚI\nTRỢ GIÁ ĐẾN\n3 TRIỆU',
      headingLabel: 'Dòng tiêu đề lớn phía trên:',
      headingPresets: LAPTOP_KM4_HEADING_PRESETS,
      brandToggleLabel: 'Hiện biểu tượng (icon) trong 4 ô',
      pricePresets: []
    },
    bangten: {
      id: 'bangten',
      shape: 'rect_badge',
      storageKey: 'phanca_bangten_sticker_config_v2',
      filePrefix: 'BangTen',
      crumbTitle: 'Bảng Tên (7.4×2.2 cm)',
      panelTitle: 'BẢNG TÊN — MẪU MỚI (7.4×2.2 CM)',
      panelSub: 'Chuẩn kích thước thực 7.4×2.2 cm (74×22 mm) căn đầu trang A4 đứng — nhập trực tiếp trên từng thẻ',
      hasOldPrice: false,
      directOnly: true,
      allowedLayouts: [6, 12, 20],
      defaultPerPage: 20,
      defaultBadgeName: 'TÊN',
      defaultBadgeDept: 'BỘ PHẬN',
      brandToggleLabel: 'Hiện logo biểu tượng bên trái',
      pricePresets: []
    },
    dienthoai: {
      id: 'dienthoai',
      shape: 'rect_7x10',
      storageKey: 'phanca_dienthoai_sticker_config_v1',
      filePrefix: 'DienThoai_7x10',
      crumbTitle: 'Điện Thoại (6 cái • 7×10 cm)',
      panelTitle: 'STICKER ĐIỆN THOẠI — 6 CÁI / A4 NGANG (7×10 CM)',
      panelSub: '6 cái chuẩn 7×10 cm trên khổ A4 ngang — bấm trực tiếp vào từng sticker để nhập',
      hasOldPrice: true,
      directOnly: true,
      allowedLayouts: [6],
      defaultPerPage: 6,
      defaultCategory: 'ĐIỆN THOẠI',
      defaultHeading: 'GIÁ SỐC',
      defaultPhonePct: '-00 %',
      defaultOldPrice: '00.000.000Đ',
      defaultPrice: '00.000.000Đ',
      defaultFootnote: 'KHUYẾN MÃI HOẶC ÁP DỤNG HOẶC LƯU Ý',
      categoryLabel: 'Thanh tiêu đề ngành hàng (nền đen trên cùng):',
      headingLabel: 'Tiêu đề nổi bật:',
      headingPresets: OCT_HEADING_PRESETS,
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 12.990.000Đ, 24.990.000Đ...',
      priceLabel: 'Giá giảm cỡ đại (tự thu gọn đuôi .000Đ):',
      pricePlaceholder: 'VD: 9.990.000Đ, 19.990.000Đ...',
      pricePresets: ['00.000.000Đ', '2.990.000Đ', '4.990.000Đ', '9.990.000Đ', '19.990.000Đ']
    },
    mln: {
      id: 'mln',
      shape: 'rect_7x10',
      storageKey: 'phanca_mln_sticker_config_v1',
      filePrefix: 'Sticker_MLN_A4',
      crumbTitle: 'Sticker MLN (1 cái / A4 đứng)',
      panelTitle: 'STICKER MLN — 1 CÁI VỪA TRANG A4 ĐỨNG',
      panelSub: '1 cái vừa trang A4 đứng — bấm trực tiếp lên sticker để nhập nội dung',
      hasOldPrice: true,
      directOnly: true,
      allowedLayouts: [1],
      defaultPerPage: 1,
      defaultCategory: 'MÁY LỌC NƯỚC',
      defaultHeading: 'GIÁ SỐC',
      defaultPhonePct: '-00 %',
      defaultOldPrice: '00.000.000Đ',
      defaultPrice: '00.000.000Đ',
      defaultFootnote: 'KHUYẾN MÃI HOẶC ÁP DỤNG HOẶC LƯU Ý',
      categoryLabel: 'Thanh tiêu đề ngành hàng (nền đen trên cùng):',
      headingLabel: 'Tiêu đề nổi bật:',
      headingPresets: OCT_HEADING_PRESETS,
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 8.990.000Đ, 12.990.000Đ...',
      priceLabel: 'Giá giảm cỡ đại (tự thu gọn đuôi .000Đ):',
      pricePlaceholder: 'VD: 5.990.000Đ, 9.990.000Đ...',
      pricePresets: ['00.000.000Đ', '3.990.000Đ', '5.990.000Đ', '7.990.000Đ', '9.990.000Đ']
    },
    trangtri: {
      id: 'trangtri',
      shape: 'decor_square',
      artUrl: GS_TRANGTRI_URL,
      fileSlug: 'TrangTri_TraiTim',
      storageKey: 'phanca_trangtri_sticker_config_v1',
      filePrefix: 'TrangTri_TraiTim',
      crumbTitle: 'Hoạ Tiết (Trắng Đen)',
      panelTitle: 'HOẠ TIẾT — BẢN IN TRẮNG ĐEN',
      panelSub: 'Hình trái tim đôi mực đen nền trong suốt 100% trên khổ giấy A4 đứng',
      hasOldPrice: false,
      directOnly: true,
      allowedLayouts: [1, 2, 4, 6],
      defaultPerPage: 2,
      pricePresets: []
    },
    xuan: {
      id: 'xuan',
      shape: 'decor_diamond',
      artUrl: GS_XUAN_URL,
      frameUrl: GS_TET_FRAME_URL,
      originalArtworkWord: 'xuân',
      originalFontOptionLabel: 'Ảnh tách gốc chữ Xuân (tự đổi sang Đức Thủy khi nhập chữ khác)',
      fallbackCustomFont: 'ducthuy',
      fileSlug: 'ChuXuan',
      storageKey: 'phanca_xuan_sticker_config_v2',
      filePrefix: 'Xuan',
      crumbTitle: 'Chữ Xuân',
      panelTitle: 'CHỮ XUÂN — IN A4 ĐỨNG',
      panelSub: 'Mẫu hình thoi chữ thư pháp Xuân viền đen đôi — tuỳ chỉnh nội dung giống Sticker Tết',
      hasOldPrice: false,
      directOnly: false,
      allowedLayouts: [1, 2, 4, 6],
      defaultPerPage: 1,
      defaultCalligText: 'Xuân',
      defaultCalligFont: 'original',
      defaultCalligTitleCase: true,
      defaultCalligScale: 135,
      pricePresets: []
    },
    tron: {
      id: 'tron',
      shape: 'decor_circle',
      artUrl: GS_TRON_URL,
      frameUrl: GS_TRON_FRAME_URL,
      originalArtworkWord: 'tết',
      originalFontOptionLabel: 'Ảnh tách gốc chữ Tết tròn (tự đổi sang Thiên Ân khi nhập chữ khác)',
      fallbackCustomFont: 'thienan',
      fileSlug: 'Tron_Tet',
      storageKey: 'phanca_tron_sticker_config_v1',
      filePrefix: 'Tron',
      crumbTitle: 'Mẫu Tròn',
      panelTitle: 'MẪU TRÒN — IN A4 ĐỨNG',
      panelSub: 'Mẫu hình tròn chữ thư pháp viền đen đôi — tuỳ chỉnh nội dung giống Sticker Tết',
      hasOldPrice: false,
      directOnly: false,
      allowedLayouts: [1, 2, 4, 6],
      defaultPerPage: 1,
      defaultCalligText: 'Tết',
      defaultCalligFont: 'original',
      defaultCalligTitleCase: true,
      defaultCalligScale: 135,
      pricePresets: []
    }
  };

  const GS_CONTENT_KEYS = [
    'heading', 'productName', 'oldPriceText', 'priceText',
    'eventTitle', 'dateBanner', 'categoryName', 'promoLabel', 'footnote',
    'circleLine1', 'circleLine2', 'circleLine3', 'circleSub', 'circleFoot1', 'circleFoot2',
    'laptopTopTitle', 'laptopTopPrice', 'laptopBotTitle',
    'kmBox1', 'kmBox2', 'kmBox3', 'kmBox4',
    'badgeName', 'badgeDept', 'phonePct', 'calligText',
    'timeLabel', 'timeValue'
  ];
  const GS_PRICE_FORMAT_KEYS = new Set(['oldPriceText', 'priceText', 'laptopTopPrice']);

  let activeView = 'gallery'; // 'gallery' | 'tet' | any key in GS_VARIANTS
  let activeHubGroup = 'all'; // 'all' | 'trangtri' | 'congviec'
  let activeVariantId = 'giasoc';
  let gsState = buildDefaultStateForVariant('giasoc');
  const gsImgCache = {};
  const gsDataUrlCache = new Map();
  let activeEditSlot = null; // null | 0..5 (đang nhập trực tiếp trên sticker)
  let lastEditedSlotIdx = 0;
  let activeInlineEdit = null; // { slotIdx, key, prevValue, userEdited, inputEl, hotspotEl }
  let gsRenderSeq = 0;
  let gsTextDebounce = null;
  let gsResizeTimer = null;
  let gsExportingPdf = false;

  function getActiveVariant() {
    return GS_VARIANTS[activeVariantId] || GS_VARIANTS.giasoc;
  }

  function isRectPortraitVariant(v) {
    return !!(v && v.shape === 'rect_portrait');
  }

  function isRectLandscapeVariant(v) {
    return !!(v && v.shape === 'rect_landscape');
  }

  function isBadgeVariant(v) {
    return !!(v && v.shape === 'rect_badge');
  }

  function isCard7x10Variant(v) {
    return !!(v && v.shape === 'rect_7x10');
  }

  function isDecorVariant(v) {
    return !!(v && (v.shape === 'decor_square' || v.shape === 'decor_diamond' || v.shape === 'decor_circle'));
  }

  function isDecorDiamondVariant(v) {
    return !!(v && v.shape === 'decor_diamond');
  }

  function isDecorCircleVariant(v) {
    return !!(v && v.shape === 'decor_circle');
  }

  function isCalligDiamondVariant(v) {
    return isDecorDiamondVariant(v) || isDecorCircleVariant(v);
  }

  function isRectVariant(v) {
    return isRectPortraitVariant(v) || isRectLandscapeVariant(v) || isBadgeVariant(v) || isCard7x10Variant(v) || isDecorVariant(v);
  }

  function isCircleVariant(v) {
    return !!(v && v.shape === 'circle');
  }

  function isLaptopHssvVariant(v) {
    return !!(v && v.rectStyle === 'laptop_hssv');
  }

  function isLaptopKm4Variant(v) {
    return !!(v && v.rectStyle === 'laptop_km4');
  }

  function isGioVangVariant(v) {
    return !!(v && v.rectStyle === 'giovang');
  }

  function buildDefaultStateForVariant(variantId) {
    const v = GS_VARIANTS[variantId] || GS_VARIANTS.giasoc;
    return {
      variant: v.id,
      heading: v.defaultHeading || 'GIÁ SỐC',
      productName: v.defaultProduct || 'TÊN SẢN PHẨM',
      oldPriceText: v.defaultOldPrice || '',
      priceText: v.defaultPrice || '00K',
      eventTitle: v.defaultEventTitle || 'NGÀY SALE\nSẬP SÀN',
      dateBanner: v.defaultDateBanner || 'DUY NHẤT 0 NGÀY TỪ 00/00 - 00/00',
      categoryName: v.defaultCategory || 'TÊN NGÀNH HÀNG',
      promoLabel: v.defaultPromoLabel || 'GIẢM\nTHÊM',
      footnote: v.defaultFootnote || 'TRỪ 1 SỐ SẢN PHẨM ĐÃ CÓ KHUYẾN MÃI GIẢM SỐC',
      circleLine1: v.defaultCircleLine1 || 'HOÀN',
      circleLine2: v.defaultCircleLine2 || 'TIỀN',
      circleLine3: v.defaultCircleLine3 || 'QUYỀN',
      circleSub: v.defaultCircleSub || 'NẾU NƠI ĐÂU\nRẺ HƠN',
      circleFoot1: v.defaultCircleFoot1 || 'THỦ TỤC ĐƠN GIẢN',
      circleFoot2: v.defaultCircleFoot2 || 'DUYỆT NHANH 3 PHÚT',
      laptopTopTitle: v.defaultLaptopTopTitle || 'TOÀN BỘ LAPTOP\nGIẢM THÊM ĐẾN',
      laptopTopPrice: v.defaultLaptopTopPrice || '300 K',
      laptopBotTitle: v.defaultLaptopBotTitle || 'HS-SV GIẢM THÊM ĐẾN',
      kmBox1: v.defaultKmBox1 || '100%\nTẶNG KÈM\nMS OFFICE',
      kmBox2: v.defaultKmBox2 || 'TRẢ CHẬM 0%\n0Đ TRẢ TRƯỚC',
      kmBox3: v.defaultKmBox3 || 'HSSV / GV\nGIẢM THÊM\n500K - 1 TRIỆU',
      kmBox4: v.defaultKmBox4 || 'THU CŨ ĐỔI MỚI\nTRỢ GIÁ ĐẾN\n3 TRIỆU',
      badgeName: v.defaultBadgeName || 'TÊN',
      badgeDept: v.defaultBadgeDept || 'BỘ PHẬN',
      phonePct: v.defaultPhonePct || '-00 %',
      calligText: typeof v.defaultCalligText === 'string' ? v.defaultCalligText : 'Xuân',
      calligFont: v.defaultCalligFont || 'original',
      calligTitleCase: v.defaultCalligTitleCase !== false,
      calligScale: clampInt(v.defaultCalligScale, 55, 135, 135),
      priceScale: 100,
      showBrandBar: true,
      showTime: false,
      timeLabel: 'THỜI GIAN ÁP DỤNG:',
      timeValue: '00.00 - 00.00',
      bgMode: 'bw',
      perPage: v.defaultPerPage || 2,
      sizeByLayout: { 1: 194, 2: 138, 4: 94, 6: 90 },
      pageCount: 1,
      showCutGuides: true,
      viewMode: 'a4',
      slotOverrides: {}
    };
  }

  function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toUpperVi(str) {
    const raw = String(str == null ? '' : str);
    const nfc = typeof raw.normalize === 'function' ? raw.normalize('NFC') : raw;
    const upper = nfc.trim().toLocaleUpperCase('vi-VN');
    return typeof upper.normalize === 'function' ? upper.normalize('NFC') : upper;
  }

  function parsePriceNumber(raw) {
    const str = String(raw == null ? '' : raw).trim();
    if (!str) return null;
    const m = str.match(/^[\s+-]*([\d.,]+(?:\s+[\d.,]+)*)\s*(k|đ|d|vnđ|vnd)?\s*$/i);
    if (!m) return null;
    const digits = m[1].replace(/[^\d]/g, '');
    if (!digits) return null;
    let n = parseInt(digits, 10);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (m[2] && m[2].toLowerCase() === 'k') n *= 1000;
    return n;
  }

  function computeDiscountPercentLabel(oldRaw, saleRaw) {
    const oldVal = parsePriceNumber(oldRaw);
    const saleVal = parsePriceNumber(saleRaw);
    if (!oldVal || !saleVal || oldVal <= saleVal) return null;
    const rawPct = ((oldVal - saleVal) / oldVal) * 100;
    const pct = Math.min(99, Math.max(1, Math.round(rawPct)));
    return `-${pct} %`;
  }

  function clearSlotOverrideKey(key) {
    if (!key || !gsState || !gsState.slotOverrides || typeof gsState.slotOverrides !== 'object') return;
    Object.keys(gsState.slotOverrides).forEach(sk => {
      const ov = gsState.slotOverrides[sk];
      if (ov && typeof ov === 'object' && key in ov) {
        delete ov[key];
        if (Object.keys(ov).length === 0) {
          delete gsState.slotOverrides[sk];
        }
      }
    });
  }

  function syncAutoPhonePctForMaster() {
    if (!isCard7x10Variant(getActiveVariant())) return;
    const autoPct = computeDiscountPercentLabel(gsState.oldPriceText, gsState.priceText);
    if (!autoPct) return;
    gsState.phonePct = autoPct;
    clearSlotOverrideKey('phonePct');
    const ppInp = document.getElementById('gsInputPhonePct');
    if (ppInp && document.activeElement !== ppInp) ppInp.value = autoPct;
  }

  function syncAutoPhonePctForSlot(slotIdx) {
    if (!isCard7x10Variant(getActiveVariant())) return;
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    if (perPage <= 1) {
      syncAutoPhonePctForMaster();
      return;
    }
    const eff = getEffectiveSlotState(slotIdx);
    const autoPct = computeDiscountPercentLabel(eff.oldPriceText, eff.priceText);
    if (!autoPct) return;
    if (!gsState.slotOverrides || typeof gsState.slotOverrides !== 'object') {
      gsState.slotOverrides = {};
    }
    const sk = String(slotIdx);
    const cur = Object.assign({}, gsState.slotOverrides[sk] || {});
    if (autoPct === (gsState.phonePct || '')) {
      delete cur.phonePct;
    } else {
      cur.phonePct = autoPct;
    }
    if (Object.keys(cur).length === 0) delete gsState.slotOverrides[sk];
    else gsState.slotOverrides[sk] = cur;
  }

  function formatPriceWithDots(raw) {
    const str = String(raw == null ? '' : raw);
    if (!str) return '';
    const m = str.match(/^(\s*[+-]?\s*)([\d.,]+(?:\s+[\d.,]+)*)(\s*.*)$/);
    if (!m) return str;
    const prefix = m[1];
    const numPart = m[2];
    const suffix = m[3];
    const cleanSuffix = suffix.trim();
    if (cleanSuffix && !/^(đ|d|k|%|vnđ|vnd)$/i.test(cleanSuffix)) {
      return str;
    }
    const digitsOnly = numPart.replace(/[^\d]/g, '');
    if (!digitsOnly) return str;
    const formattedDigits = digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${prefix}${formattedDigits}${suffix}`;
  }

  function computeCaretAfterDotFormat(raw, formatted, rawCaretPos) {
    if (typeof rawCaretPos !== 'number' || rawCaretPos < 0) return formatted.length;
    const m = raw.match(/^(\s*[+-]?\s*)([\d.,]+(?:\s+[\d.,]+)*)(\s*.*)$/);
    if (!m) return Math.min(rawCaretPos, formatted.length);
    const prefix = m[1];
    const numEndInRaw = prefix.length + m[2].length;
    if (rawCaretPos > numEndInRaw) {
      return Math.max(0, formatted.length - (raw.length - rawCaretPos));
    }
    if (rawCaretPos <= prefix.length) {
      return Math.min(rawCaretPos, formatted.length);
    }
    const digitsBefore = raw.slice(prefix.length, rawCaretPos).replace(/[^\d]/g, '').length;
    if (digitsBefore === 0) return prefix.length;
    let seen = 0;
    for (let i = prefix.length; i < formatted.length; i++) {
      if (/\d/.test(formatted[i])) {
        seen++;
        if (seen === digitsBefore) {
          return i + 1;
        }
      }
    }
    return formatted.length;
  }

  // --------------------------------------------------------------------------
  // 1. GALLERY HUB ROUTER (CHỌN MẪU STICKER -> MỞ CHI TIẾT TUỲ CHỈNH & IN)
  // --------------------------------------------------------------------------

  function openStickerView(viewName) {
    const isOctVariant = !!GS_VARIANTS[viewName];
    const isShipView = viewName === 'chuyenhang';
    const isLotteryView = viewName === 'lottery';
    const isTthhView = viewName === 'bienbantthh';
    const isBaoGiaView = viewName === 'baogia';
    const isHopDongView = viewName === 'hopdong2026';
    const target = (viewName === 'tet' || isShipView || isLotteryView || isTthhView || isBaoGiaView || isHopDongView || isOctVariant) ? viewName : 'gallery';
    activeView = target;

    const hub = document.getElementById('stGalleryHub');
    const tetWrap = document.getElementById('stDetailTetWrap');
    const gsWrap = document.getElementById('stDetailGiaSocWrap');
    const shipWrap = document.getElementById('stDetailShipWrap');
    const lotteryWrap = document.getElementById('stDetailLotteryWrap');
    const tthhWrap = document.getElementById('stDetailTthhWrap');
    const baoGiaWrap = document.getElementById('stDetailBaoGiaWrap');
    const hopDongWrap = document.getElementById('stDetailHopDong2026Wrap');
    const secLottery = document.getElementById('sectionLottery');

    if (hub) hub.classList.toggle('hidden', target !== 'gallery');
    if (tetWrap) tetWrap.classList.toggle('hidden', target !== 'tet');
    if (gsWrap) gsWrap.classList.toggle('hidden', !isOctVariant);
    if (shipWrap) shipWrap.classList.toggle('hidden', !isShipView);
    if (lotteryWrap) lotteryWrap.classList.toggle('hidden', !isLotteryView);
    if (tthhWrap) tthhWrap.classList.toggle('hidden', !isTthhView);
    if (baoGiaWrap) baoGiaWrap.classList.toggle('hidden', !isBaoGiaView);
    if (hopDongWrap) hopDongWrap.classList.toggle('hidden', !isHopDongView);
    if (secLottery && secLottery.style) secLottery.style.display = isLotteryView ? 'block' : 'none';

    if (target === 'tet') {
      activeEditSlot = null;
      activeInlineEdit = null;
      if (typeof window.renderStickerTab === 'function') {
        window.renderStickerTab();
      }
    } else if (isShipView) {
      activeEditSlot = null;
      activeInlineEdit = null;
      renderShipTab();
    } else if (isTthhView) {
      activeEditSlot = null;
      activeInlineEdit = null;
      renderTthhTab();
    } else if (isBaoGiaView) {
      activeEditSlot = null;
      activeInlineEdit = null;
      renderBaoGiaTab();
    } else if (isHopDongView) {
      activeEditSlot = null;
      activeInlineEdit = null;
      renderHopDong2026Tab();
    } else if (isLotteryView) {
      activeEditSlot = null;
      activeInlineEdit = null;
      if (typeof window.renderLotteryTab === 'function') {
        window.renderLotteryTab();
      }
    } else if (isOctVariant) {
      selectOctagonVariant(target);
      renderGiaSocTab();
    } else {
      activeEditSlot = null;
      activeInlineEdit = null;
    }

    try {
      const sec = document.getElementById('sectionSticker');
      if (sec && typeof sec.scrollIntoView === 'function' && window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (e) { }
  }

  function selectOctagonVariant(variantId) {
    activeVariantId = GS_VARIANTS[variantId] ? variantId : 'giasoc';
    activeEditSlot = null;
    lastEditedSlotIdx = 0;
    activeInlineEdit = null;
    gsDataUrlCache.clear();
    loadGsState(activeVariantId);
    applyVariantUiChrome();
    renderSlotEditorPanel();
  }

  function applyVariantUiChrome() {
    const v = getActiveVariant();
    const isCircle = isCircleVariant(v);
    const isBadge = isBadgeVariant(v);
    const isCard7x10 = isCard7x10Variant(v);
    const isCalligDiamond = isCalligDiamondVariant(v);
    const isCalligCircle = isDecorCircleVariant(v);
    const isLaptop = isLaptopHssvVariant(v);
    const isLaptopKm4 = isLaptopKm4Variant(v);
    const isGioVang = isGioVangVariant(v);
    const isOct = !isRectVariant(v) && !isCircle;
    const isPortraitEvent = isRectPortraitVariant(v) && !isGioVang;
    const isLandscapeSale = isRectLandscapeVariant(v) && !isLaptop && !isLaptopKm4;
    const cStyle = isCircle ? v.circleStyle : '';

    const setTxt = (id, t) => {
      const el = document.getElementById(id);
      if (el) el.textContent = t;
    };
    const setHidden = (id, hidden) => {
      const el = document.getElementById(id);
      if (el && el.classList) el.classList.toggle('is-hidden-group', !!hidden);
    };

    const wsRoot = document.getElementById('gsWorkspaceRoot');
    if (wsRoot && wsRoot.classList) {
      wsRoot.classList.toggle('is-rect-portrait', isRectPortraitVariant(v));
      wsRoot.classList.toggle('is-rect-landscape', isRectLandscapeVariant(v));
      wsRoot.classList.toggle('is-landscape-upright', !!v.uprightLandscapePage);
      wsRoot.classList.toggle('is-giovang', isGioVang);
      wsRoot.classList.toggle('is-circle', isCircle);
      wsRoot.classList.toggle('is-badge', isBadge);
      wsRoot.classList.toggle('is-card-7x10', isCard7x10);
      wsRoot.classList.toggle('is-callig-diamond', isDecorDiamondVariant(v));
      wsRoot.classList.toggle('is-callig-circle', isCalligCircle);
      wsRoot.classList.toggle('is-direct-only', !!v.directOnly);
    }

    setTxt('gsDetailCrumbTitle', v.crumbTitle);
    setTxt('gsPanelTitle', v.panelTitle);
    setTxt('gsPanelSubtitle', v.panelSub);
    if (v.priceLabel) setTxt('gsPriceInputLabel', v.priceLabel);
    if (v.headingLabel) setTxt('gsHeadingInputLabel', v.headingLabel);
    if (v.eventTitleLabel) setTxt('gsEventTitleLabel', v.eventTitleLabel);
    setTxt('gsDateBannerLabel', v.dateBannerLabel || 'Dòng ngày áp dụng (nền đen chữ trắng):');
    setTxt('gsPromoLabelText', v.promoLabelText || 'Chữ bên trái mức giảm (Enter để xuống dòng):');
    setTxt('gsCategoryLabel', v.categoryLabel || 'Tên ngành hàng (trong khung):');
    if (v.circleLine1Label) setTxt('gsCircleLine1Label', v.circleLine1Label);
    if (v.circleLine2Label) setTxt('gsCircleLine2Label', v.circleLine2Label);
    if (v.circleLine3Label) setTxt('gsCircleLine3Label', v.circleLine3Label);
    setTxt('gsShowBrandBarLabel', v.brandToggleLabel || 'Hiện thanh logo thegioididong.com | Điện máy XANH');

    // Ẩn / hiện nhóm ô nhập phù hợp theo từng loại sticker
    const showHeading = isOct || isLandscapeSale || isLaptopKm4 || isCard7x10 || cStyle === 'tracham';
    const showPrice = isOct || isPortraitEvent || isGioVang || isLandscapeSale || isLaptop || isCard7x10 || cStyle === 'tracham';
    const showPromo = isPortraitEvent || isGioVang || cStyle === 'tracham';

    setHidden('gsEventTitleFieldWrap', !isPortraitEvent && !isLandscapeSale && !isGioVang);
    setHidden('gsDateBannerFieldWrap', !isPortraitEvent && !isGioVang);
    setHidden('gsCategoryFieldWrap', !isPortraitEvent && !isCard7x10);
    setHidden('gsCategoryPresetsWrap', !isCard7x10);
    setHidden('gsPromoLabelFieldWrap', !showPromo);
    setHidden('gsFootnoteFieldWrap', !isPortraitEvent && !isCard7x10);

    setHidden('gsLaptopTopTitleFieldWrap', !isLaptop);
    setHidden('gsLaptopTopPriceFieldWrap', !isLaptop);
    setHidden('gsLaptopBotTitleFieldWrap', !isLaptop);
    setHidden('gsKmBox1FieldWrap', !isLaptopKm4);
    setHidden('gsKmBox2FieldWrap', !isLaptopKm4);
    setHidden('gsKmBox3FieldWrap', !isLaptopKm4);
    setHidden('gsKmBox4FieldWrap', !isLaptopKm4);
    setHidden('gsBadgeNameFieldWrap', !isBadge);
    setHidden('gsBadgeDeptFieldWrap', !isBadge);
    setHidden('gsCalligTextFieldWrap', !isCalligDiamond);
    setHidden('gsCalligFontFieldWrap', !isCalligDiamond);
    setHidden('gsCalligTitleCaseRow', !isCalligDiamond);
    setHidden('gsCalligScaleFieldWrap', !isCalligDiamond);
    setHidden('gsPhonePctFieldWrap', !isCard7x10);
    setHidden('gsBrandBarToggleRow', isLaptop || isCard7x10 || isCalligDiamond);

    setHidden('gsCircleLine1FieldWrap', cStyle !== 'hoantien' && cStyle !== 'dacquyen');
    setHidden('gsCircleLine2FieldWrap', cStyle !== 'hoantien' && cStyle !== 'dacquyen');
    setHidden('gsCircleLine3FieldWrap', cStyle !== 'dacquyen');
    setHidden('gsCircleSubFieldWrap', cStyle !== 'hoantien');
    setHidden('gsCircleFoot1FieldWrap', cStyle !== 'tracham' && cStyle !== 'dacquyen');
    setHidden('gsCircleFoot2FieldWrap', cStyle !== 'tracham' && cStyle !== 'dacquyen');

    setHidden('gsHeadingFieldWrap', !showHeading);
    setHidden('gsProductFieldWrap', !isOct && !isCard7x10 && !isGioVang);
    setHidden('gsOldPriceFieldWrap', !v.hasOldPrice);
    setHidden('gsPriceFieldWrap', !showPrice);
    setHidden('gsPriceScaleFieldWrap', !showPrice);
    setHidden('gsTimeToggleRow', !isOct);
    setHidden('gsTimeFieldsWrap', !isOct || !gsState.showTime);
    const chkTime = document.getElementById('gsChkShowTime');
    if (chkTime) {
      chkTime.defaultChecked = false;
      chkTime.checked = !!gsState.showTime;
    }

    const evInp = document.getElementById('gsInputEventTitle');
    if (evInp) {
      evInp.rows = (isPortraitEvent || isGioVang) ? 2 : 1;
      evInp.placeholder = isGioVang
        ? 'VD: GIỜ VÀNG\nGIÁ SỐC'
        : (isPortraitEvent ? 'VD: NGÀY SALE\nSẬP SÀN' : 'VD: NGÀY SALE SẬP SÀN');
      evInp.value = gsState.eventTitle || '';
    }
    const dbInp = document.getElementById('gsInputDateBanner');
    if (dbInp) {
      dbInp.placeholder = isGioVang ? 'VD: TỪ 10/12 ĐẾN 12/12' : 'VD: DUY NHẤT 3 NGÀY TỪ 20/12 - 22/12';
      dbInp.value = gsState.dateBanner || '';
    }
    const catInp = document.getElementById('gsInputCategory');
    if (catInp) catInp.value = gsState.categoryName || '';
    const pmInp = document.getElementById('gsInputPromoLabel');
    if (pmInp) {
      pmInp.rows = isGioVang ? 1 : 2;
      pmInp.placeholder = isGioVang
        ? 'VD: 5 SUẤT/NGÀY, 10 SUẤT/NGÀY'
        : (cStyle === 'tracham' ? 'VD: LÃI\nSUẤT' : 'VD: GIẢM\nTHÊM');
      pmInp.value = gsState.promoLabel || '';
    }
    const fnInp = document.getElementById('gsInputFootnote');
    if (fnInp) fnInp.value = gsState.footnote || '';

    const lt1Inp = document.getElementById('gsInputLaptopTopTitle');
    if (lt1Inp) lt1Inp.value = gsState.laptopTopTitle || '';
    const lp1Inp = document.getElementById('gsInputLaptopTopPrice');
    if (lp1Inp) lp1Inp.value = gsState.laptopTopPrice || '';
    const lt2Inp = document.getElementById('gsInputLaptopBotTitle');
    if (lt2Inp) lt2Inp.value = gsState.laptopBotTitle || '';
    const kb1 = document.getElementById('gsInputKmBox1');
    if (kb1) kb1.value = gsState.kmBox1 || '';
    const kb2 = document.getElementById('gsInputKmBox2');
    if (kb2) kb2.value = gsState.kmBox2 || '';
    const kb3 = document.getElementById('gsInputKmBox3');
    if (kb3) kb3.value = gsState.kmBox3 || '';
    const kb4 = document.getElementById('gsInputKmBox4');
    if (kb4) kb4.value = gsState.kmBox4 || '';
    const bnInp = document.getElementById('gsInputBadgeName');
    if (bnInp) bnInp.value = gsState.badgeName || '';
    const bdInp = document.getElementById('gsInputBadgeDept');
    if (bdInp) bdInp.value = gsState.badgeDept || '';
    const ppInp = document.getElementById('gsInputPhonePct');
    if (ppInp) ppInp.value = gsState.phonePct || '';
    const cgInp = document.getElementById('gsInputCalligText');
    if (cgInp) cgInp.value = gsState.calligText || '';
    const cgFont = document.getElementById('gsSelectCalligFont');
    if (cgFont) cgFont.value = GS_CALLIG_FONTS[gsState.calligFont] ? gsState.calligFont : 'original';
    const cgOrigOpt = document.getElementById('gsCalligOrigFontOption');
    if (cgOrigOpt && v.originalFontOptionLabel) cgOrigOpt.textContent = v.originalFontOptionLabel;
    const cgTitle = document.getElementById('gsChkCalligTitleCase');
    if (cgTitle) cgTitle.checked = gsState.calligTitleCase !== false;
    const cgScale = document.getElementById('gsRangeCalligScale');
    if (cgScale) cgScale.value = String(clampInt(gsState.calligScale, 55, 135, 135));

    const c1Inp = document.getElementById('gsInputCircleLine1');
    if (c1Inp) c1Inp.value = gsState.circleLine1 || '';
    const c2Inp = document.getElementById('gsInputCircleLine2');
    if (c2Inp) c2Inp.value = gsState.circleLine2 || '';
    const c3Inp = document.getElementById('gsInputCircleLine3');
    if (c3Inp) c3Inp.value = gsState.circleLine3 || '';
    const cSubInp = document.getElementById('gsInputCircleSub');
    if (cSubInp) cSubInp.value = gsState.circleSub || '';
    const cf1Inp = document.getElementById('gsInputCircleFoot1');
    if (cf1Inp) cf1Inp.value = gsState.circleFoot1 || '';
    const cf2Inp = document.getElementById('gsInputCircleFoot2');
    if (cf2Inp) cf2Inp.value = gsState.circleFoot2 || '';

    const priceInp = document.getElementById('gsInputPrice');
    if (priceInp) {
      if (v.pricePlaceholder) priceInp.placeholder = v.pricePlaceholder;
      priceInp.value = gsState.priceText;
    }

    const oldLbl = document.getElementById('gsOldPriceLabel');
    if (oldLbl && v.oldPriceLabel) oldLbl.textContent = v.oldPriceLabel;

    const oldInp = document.getElementById('gsInputOldPrice');
    if (oldInp) {
      if (v.oldPricePlaceholder) oldInp.placeholder = v.oldPricePlaceholder;
      oldInp.value = gsState.oldPriceText || '';
    }

    const headInp = document.getElementById('gsInputHeading');
    if (headInp) headInp.value = gsState.heading;
    const prodInp = document.getElementById('gsInputProduct');
    if (prodInp) prodInp.value = gsState.productName;

    // Cập nhật nút gợi ý tiêu đề & giá theo từng mẫu
    const headPresetsWrap = document.getElementById('gsHeadingPresetsWrap');
    if (headPresetsWrap && Array.isArray(v.headingPresets)) {
      headPresetsWrap.innerHTML = v.headingPresets
        .map(h => `<button type="button" class="gs-preset-btn gs-heading-preset" data-heading="${escapeHtml(h)}">${escapeHtml(h)}</button>`)
        .join('');
    }

    const presetsWrap = document.getElementById('gsPricePresetsWrap');
    if (presetsWrap && Array.isArray(v.pricePresets)) {
      presetsWrap.innerHTML = v.pricePresets
        .map(p => `<button type="button" class="gs-preset-btn gs-price-preset" data-price="${escapeHtml(p)}">${escapeHtml(p)}</button>`)
        .join('');
    }

    // Ẩn / hiện các nút bố cục theo allowedLayouts của từng mẫu (VD: Điện Thoại chỉ giữ 1 & 6)
    const allowedLayouts = Array.isArray(v.allowedLayouts) && v.allowedLayouts.length ? v.allowedLayouts : [1, 2, 4, 6];
    const layoutMap = getActiveLayoutMap();
    [1, 2, 4, 6].forEach(n => {
      setHidden(`gsBtnLayout${n}`, !allowedLayouts.includes(n));
      setTxt(`gsLayoutTitle${n}`, (layoutMap[n] && layoutMap[n].titleLabel) ? layoutMap[n].titleLabel : `${n} cái / A4`);
      if (layoutMap[n] && layoutMap[n].subLabel) {
        setTxt(`gsLayoutSub${n}`, layoutMap[n].subLabel);
      }
    });
  }

  function setHubGroupFilter(groupKey) {
    const next = (groupKey === 'trangtri' || groupKey === 'congviec' || groupKey === 'hanhchinh') ? groupKey : 'all';
    activeHubGroup = next;
    const grpDecor = document.getElementById('stHubGroupTrangTri');
    const grpWork = document.getElementById('stHubGroupCongViec');
    const grpAdmin = document.getElementById('stHubGroupHanhChinh');
    if (grpDecor && grpDecor.classList) {
      grpDecor.classList.toggle('hidden', next !== 'all' && next !== 'trangtri');
    }
    if (grpWork && grpWork.classList) {
      grpWork.classList.toggle('hidden', next !== 'all' && next !== 'congviec');
    }
    if (grpAdmin && grpAdmin.classList) {
      grpAdmin.classList.toggle('hidden', next !== 'all' && next !== 'hanhchinh');
    }
    document.querySelectorAll('.st-hub-filter-pill').forEach(btn => {
      const isMatch = (btn.dataset && btn.dataset.hubGroup) === next;
      if (btn.classList) btn.classList.toggle('active', isMatch);
      if (typeof btn.setAttribute === 'function') {
        btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      }
    });
  }

  function bindGalleryHubEvents() {
    const hubFilter = document.getElementById('stHubGroupFilter');
    if (hubFilter) {
      hubFilter.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('.st-hub-filter-pill')
          : null;
        if (!btn) return;
        setHubGroupFilter(btn.dataset ? btn.dataset.hubGroup : 'all');
      });
    }

    const mapCards = [
      ['stCardOpenTet', 'tet'],
      ['stCardOpenGiaSoc', 'giasoc'],
      ['stCardOpenGachGia', 'gachgia'],
      ['stCardOpenGachGia1M', 'gachgia1m'],
      ['stCardOpenGiamSoc', 'giamsoc'],
      ['stCardOpenEvent10', 'event10'],
      ['stCardOpenEvent5', 'event5'],
      ['stCardOpenGioVang', 'giovang'],
      ['stCardOpenDongGia', 'donggia'],
      ['stCardOpenSaleGiaSoc', 'salegiasoc'],
      ['stCardOpenHoanTien', 'hoantien'],
      ['stCardOpenTraCham', 'tracham'],
      ['stCardOpenDacQuyen', 'dacquyen'],
      ['stCardOpenLaptopHssv', 'laptophssv'],
      ['stCardOpenLaptopKm4', 'laptopkm4'],
      ['stCardOpenBangTen', 'bangten'],
      ['stCardOpenDienThoai', 'dienthoai'],
      ['stCardOpenMln', 'mln'],
      ['stCardOpenTrangTri', 'trangtri'],
      ['stCardOpenXuan', 'xuan'],
      ['stCardOpenTron', 'tron'],
      ['stCardOpenChuyenHang', 'chuyenhang'],
      ['stCardOpenLottery', 'lottery'],
      ['stCardOpenBienBanTthh', 'bienbantthh'],
      ['stCardOpenBaoGia', 'baogia'],
      ['stCardOpenHopDong2026', 'hopdong2026']
    ];
    mapCards.forEach(([id, view]) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => openStickerView(view));
    });

    document.querySelectorAll('.st-btn-back-hub').forEach(btn => {
      btn.addEventListener('click', () => openStickerView('gallery'));
    });

    const tabStickerBtn = document.getElementById('tabNavSticker');
    if (tabStickerBtn) {
      tabStickerBtn.addEventListener('click', () => {
        if (activeView !== 'gallery') {
          openStickerView('gallery');
        }
      });
    }
  }

  // --------------------------------------------------------------------------
  // 2. PERSISTENCE PER VARIANT
  // --------------------------------------------------------------------------

  function loadGsState(variantId) {
    const v = GS_VARIANTS[variantId || activeVariantId] || GS_VARIANTS.giasoc;
    const merged = buildDefaultStateForVariant(v.id);
    try {
      const raw = localStorage.getItem(v.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.heading === 'string') merged.heading = parsed.heading;
          if (typeof parsed.productName === 'string') merged.productName = parsed.productName;
          if (typeof parsed.oldPriceText === 'string') merged.oldPriceText = formatPriceWithDots(parsed.oldPriceText);
          if (typeof parsed.priceText === 'string') merged.priceText = formatPriceWithDots(parsed.priceText);
          if (typeof parsed.eventTitle === 'string') merged.eventTitle = parsed.eventTitle;
          if (typeof parsed.dateBanner === 'string') merged.dateBanner = parsed.dateBanner;
          if (typeof parsed.categoryName === 'string') merged.categoryName = parsed.categoryName;
          if (typeof parsed.promoLabel === 'string') merged.promoLabel = parsed.promoLabel;
          if (typeof parsed.footnote === 'string') merged.footnote = parsed.footnote;
          if (typeof parsed.circleLine1 === 'string') merged.circleLine1 = parsed.circleLine1;
          if (typeof parsed.circleLine2 === 'string') merged.circleLine2 = parsed.circleLine2;
          if (typeof parsed.circleLine3 === 'string') merged.circleLine3 = parsed.circleLine3;
          if (typeof parsed.circleSub === 'string') merged.circleSub = parsed.circleSub;
          if (typeof parsed.circleFoot1 === 'string') merged.circleFoot1 = parsed.circleFoot1;
          if (typeof parsed.circleFoot2 === 'string') merged.circleFoot2 = parsed.circleFoot2;
          if (typeof parsed.laptopTopTitle === 'string') merged.laptopTopTitle = parsed.laptopTopTitle;
          if (typeof parsed.laptopTopPrice === 'string') merged.laptopTopPrice = formatPriceWithDots(parsed.laptopTopPrice);
          if (typeof parsed.laptopBotTitle === 'string') merged.laptopBotTitle = parsed.laptopBotTitle;
          if (typeof parsed.kmBox1 === 'string') merged.kmBox1 = parsed.kmBox1;
          if (typeof parsed.kmBox2 === 'string') merged.kmBox2 = parsed.kmBox2;
          if (typeof parsed.kmBox3 === 'string') merged.kmBox3 = parsed.kmBox3;
          if (typeof parsed.kmBox4 === 'string') merged.kmBox4 = parsed.kmBox4;
          if (typeof parsed.badgeName === 'string') merged.badgeName = parsed.badgeName;
          if (typeof parsed.badgeDept === 'string') merged.badgeDept = parsed.badgeDept;
          if (typeof parsed.phonePct === 'string') merged.phonePct = parsed.phonePct;
          if (typeof parsed.calligText === 'string') merged.calligText = parsed.calligText;
          if (typeof parsed.calligFont === 'string' && GS_CALLIG_FONTS[parsed.calligFont]) merged.calligFont = parsed.calligFont;
          if (typeof parsed.calligTitleCase === 'boolean') merged.calligTitleCase = parsed.calligTitleCase;
          if (typeof parsed.calligScale !== 'undefined') merged.calligScale = clampInt(parsed.calligScale, 55, 135, 135);
          merged.priceScale = clampInt(parsed.priceScale, 70, 125, 100);
          merged.showBrandBar = parsed.showBrandBar !== false;
          merged.showTime = parsed.showTime === true;
          if (typeof parsed.timeLabel === 'string') merged.timeLabel = parsed.timeLabel;
          if (typeof parsed.timeValue === 'string') merged.timeValue = parsed.timeValue;
          merged.bgMode = 'bw';
          merged.perPage = normalizePerPageForVariant(parsed.perPage, v);
          merged.pageCount = clampInt(parsed.pageCount, 1, 50, 1);
          merged.showCutGuides = parsed.showCutGuides !== false;
          merged.viewMode = 'a4';

          if (parsed.sizeByLayout && typeof parsed.sizeByLayout === 'object') {
            [1, 2, 4, 6].forEach(k => {
              const spec = GS_LAYOUT_SPECS[k];
              merged.sizeByLayout[k] = clampInt(parsed.sizeByLayout[k], spec.minMm, spec.maxMm, spec.defaultSizeMm);
            });
          }

          if (parsed.slotOverrides && typeof parsed.slotOverrides === 'object') {
            const cleanOverrides = {};
            Object.keys(parsed.slotOverrides).forEach(slotKey => {
              const idx = parseInt(slotKey, 10);
              const rawSlot = parsed.slotOverrides[slotKey];
              if (isNaN(idx) || idx < 0 || idx > 29 || !rawSlot || typeof rawSlot !== 'object') return;
              const entry = {};
              GS_CONTENT_KEYS.forEach(k => {
                if (typeof rawSlot[k] === 'string') {
                  entry[k] = GS_PRICE_FORMAT_KEYS.has(k) ? formatPriceWithDots(rawSlot[k]) : rawSlot[k];
                }
              });
              if (Object.keys(entry).length > 0) {
                cleanOverrides[String(idx)] = entry;
              }
            });
            merged.slotOverrides = cleanOverrides;
          }

          if (isCard7x10Variant(v)) {
            if (merged.phonePct === '-00 %') {
              const autoMaster = computeDiscountPercentLabel(merged.oldPriceText, merged.priceText);
              if (autoMaster) merged.phonePct = autoMaster;
            }
            Object.keys(merged.slotOverrides || {}).forEach(sk => {
              const ov = merged.slotOverrides[sk];
              const effOld = typeof ov.oldPriceText === 'string' ? ov.oldPriceText : merged.oldPriceText;
              const effSale = typeof ov.priceText === 'string' ? ov.priceText : merged.priceText;
              const effPct = typeof ov.phonePct === 'string' ? ov.phonePct : merged.phonePct;
              if (effPct === '-00 %') {
                const autoSlot = computeDiscountPercentLabel(effOld, effSale);
                if (autoSlot && autoSlot !== merged.phonePct) {
                  ov.phonePct = autoSlot;
                }
              }
            });
          }
        }
      }
    } catch (e) { }
    gsState = merged;
  }

  function saveGsState() {
    try {
      const v = getActiveVariant();
      localStorage.setItem(v.storageKey, JSON.stringify(gsState));
    } catch (e) { }
  }

  function normalizePerPageForVariant(perPage, v) {
    const variant = v || getActiveVariant();
    const n = Number(perPage);
    if (Array.isArray(variant.allowedLayouts) && variant.allowedLayouts.length) {
      return variant.allowedLayouts.includes(n) ? n : (variant.defaultPerPage || variant.allowedLayouts[0]);
    }
    return GS_LAYOUT_SPECS[n] ? n : (variant.defaultPerPage || 2);
  }

  function getActiveLayoutMap() {
    const v = getActiveVariant();
    if (isDecorVariant(v)) return GS_DECOR_LAYOUTS;
    if (isBadgeVariant(v)) return GS_BADGE_LAYOUTS;
    if (isCard7x10Variant(v)) return GS_CARD7X10_LAYOUTS;
    if (isGioVangVariant(v)) return GS_GIOVANG_LAYOUTS;
    if (isRectPortraitVariant(v)) return GS_RECT_PORTRAIT_LAYOUTS;
    if (isRectLandscapeVariant(v)) {
      return v.uprightLandscapePage ? GS_RECT_LANDSCAPE_UPRIGHT_LAYOUTS : GS_RECT_LANDSCAPE_LAYOUTS;
    }
    return GS_LAYOUT_SPECS;
  }

  function getGsLayoutSpec() {
    const v = getActiveVariant();
    const map = getActiveLayoutMap();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    return map[perPage] || map[v.defaultPerPage || 2] || map[2] || map[1];
  }

  function getGsPageDims() {
    const spec = getGsLayoutSpec();
    const isLand = !!(spec && spec.pageLandscape);
    return {
      isLandscape: isLand,
      wMm: isLand ? GS_A4_H_MM : GS_A4_W_MM,
      hMm: isLand ? GS_A4_W_MM : GS_A4_H_MM,
      wPx: isLand ? GS_A4_H_PX : GS_A4_W_PX,
      hPx: isLand ? GS_A4_W_PX : GS_A4_H_PX
    };
  }

  function hasSlotOverride(slotIdx) {
    if (!gsState || !gsState.slotOverrides) return false;
    const ov = gsState.slotOverrides[String(slotIdx)];
    return !!(ov && typeof ov === 'object' && Object.keys(ov).length > 0);
  }

  function getEffectiveSlotState(slotIdx) {
    if (slotIdx == null || !hasSlotOverride(slotIdx)) return gsState;
    return Object.assign({}, gsState, gsState.slotOverrides[String(slotIdx)]);
  }

  function countCustomizedSlots(perPage) {
    const limit = typeof perPage === 'number' ? perPage : normalizePerPageForVariant(gsState.perPage);
    let cnt = 0;
    for (let i = 0; i < limit; i++) {
      if (hasSlotOverride(i)) cnt++;
    }
    return cnt;
  }

  function getEditableFieldsForVariant(v) {
    const variant = v || getActiveVariant();
    const isCircle = isCircleVariant(variant);
    const isBadge = isBadgeVariant(variant);
    const isCard7x10 = isCard7x10Variant(variant);
    const isLaptop = isLaptopHssvVariant(variant);
    const isLaptopKm4 = isLaptopKm4Variant(variant);
    const isGioVang = isGioVangVariant(variant);
    const isPortraitEvent = isRectPortraitVariant(variant) && !isGioVang;
    const isLandscapeSale = isRectLandscapeVariant(variant) && !isLaptop && !isLaptopKm4;
    const isOct = !isRectVariant(variant) && !isCircle;

    if (isGioVang) {
      return [
        { key: 'eventTitle', label: 'Tiêu đề lớn (Enter xuống dòng)', type: 'textarea', rows: 2, fullSpan: true },
        { key: 'dateBanner', label: 'Thời gian áp dụng', type: 'text', placeholder: 'VD: TỪ 10/12 ĐẾN 12/12' },
        { key: 'promoLabel', label: 'Số suất áp dụng', type: 'text', placeholder: 'VD: 5 SUẤT/NGÀY' },
        { key: 'productName', label: 'Tên sản phẩm', type: 'text', fullSpan: true, placeholder: 'VD: TÊN SẢN PHẨM...' },
        { key: 'oldPriceText', label: 'Giá gốc (gạch ngang)', type: 'text', formatPrice: true, placeholder: 'VD: 12.990.000' },
        { key: 'priceText', label: 'Giá giờ vàng', type: 'text', formatPrice: true, placeholder: 'VD: 9.990.000' }
      ];
    }

    if (isCalligDiamondVariant(variant)) {
      return [
        { key: 'calligText', label: 'Chữ hiển thị (Enter xuống dòng)', type: 'textarea', rows: 2, fullSpan: true }
      ];
    }
    if (isDecorVariant(variant)) return [];
    if (isCard7x10) {
      return [
        { key: 'categoryName', label: 'Ngành hàng (thanh đen trên)', type: 'text', placeholder: 'VD: ĐIỆN THOẠI, OPPO, SAMSUNG...' },
        { key: 'heading', label: 'Tiêu đề nổi bật', type: 'text', placeholder: 'VD: GIÁ SỐC, XẢ KHO...' },
        { key: 'phonePct', label: 'Mức giảm % (tự tính theo giá gốc/giảm)', type: 'text', placeholder: 'Tự tính VD: -13 % (để trống nếu ẩn)' },
        { key: 'productName', label: 'Tên sản phẩm (trong khung)', type: 'text', placeholder: 'VD: A6 PRO, IPHONE 16...' },
        { key: 'oldPriceText', label: 'Giá gốc (gạch ngang)', type: 'text', formatPrice: true, placeholder: 'VD: 6.990.000Đ' },
        { key: 'priceText', label: 'Giá giảm cỡ đại', type: 'text', formatPrice: true, placeholder: 'VD: 6.090.000Đ' },
        { key: 'footnote', label: 'Khuyến mãi / lưu ý (để trống nếu ẩn)', type: 'text', fullSpan: true, placeholder: 'VD: TRẢ CHẬM 0% LÃI SUẤT...' }
      ];
    }
    if (isBadge) {
      return [
        { key: 'badgeName', label: 'Tên hiển thị trên bảng tên', type: 'text', placeholder: 'VD: NGUYỄN VĂN A' },
        { key: 'badgeDept', label: 'Bộ phận / Chức danh', type: 'text', placeholder: 'VD: TƯ VẤN BÁN HÀNG, KHO...' }
      ];
    }
    if (isLaptop) {
      return [
        { key: 'laptopTopTitle', label: 'Tiêu đề ngăn 1 (Enter xuống dòng)', type: 'textarea', rows: 2 },
        { key: 'laptopTopPrice', label: 'Mức giảm ngăn 1', type: 'text', formatPrice: true },
        { key: 'laptopBotTitle', label: 'Tiêu đề ngăn 2', type: 'textarea', rows: 1 },
        { key: 'priceText', label: 'Mức giảm ngăn 2', type: 'text', formatPrice: true }
      ];
    }
    if (isLaptopKm4) {
      return [
        { key: 'heading', label: 'Dòng tiêu đề lớn phía trên', type: 'text', fullSpan: true },
        { key: 'kmBox1', label: 'Ô khuyến mãi 1 (Trên trái)', type: 'textarea', rows: 3 },
        { key: 'kmBox2', label: 'Ô khuyến mãi 2 (Trên phải)', type: 'textarea', rows: 3 },
        { key: 'kmBox3', label: 'Ô khuyến mãi 3 (Dưới trái)', type: 'textarea', rows: 3 },
        { key: 'kmBox4', label: 'Ô khuyến mãi 4 (Dưới phải)', type: 'textarea', rows: 3 }
      ];
    }
    if (isPortraitEvent) {
      return [
        { key: 'eventTitle', label: 'Tiêu đề sự kiện (Enter xuống dòng)', type: 'textarea', rows: 2 },
        { key: 'dateBanner', label: 'Dòng ngày áp dụng', type: 'text' },
        { key: 'categoryName', label: 'Tên ngành hàng', type: 'text' },
        { key: 'promoLabel', label: 'Chữ bên trái mức giảm', type: 'textarea', rows: 2 },
        { key: 'priceText', label: 'Mức giảm phần trăm', type: 'text', formatPrice: true },
        { key: 'footnote', label: 'Dòng chú thích dưới cùng', type: 'text', fullSpan: true }
      ];
    }
    if (isLandscapeSale) {
      return [
        { key: 'eventTitle', label: 'Tiêu đề sự kiện phía trên', type: 'text', fullSpan: true },
        { key: 'heading', label: 'Tiêu đề trong khung', type: 'text' },
        { key: 'priceText', label: 'Mức giá hiển thị lớn', type: 'text', formatPrice: true }
      ];
    }
    if (isCircle) {
      if (variant.circleStyle === 'hoantien') {
        return [
          { key: 'circleLine1', label: 'Dòng chữ phía trên', type: 'text' },
          { key: 'circleLine2', label: 'Dòng chữ lớn ở giữa', type: 'text' },
          { key: 'circleSub', label: 'Nội dung phía dưới (Enter xuống dòng)', type: 'textarea', rows: 2, fullSpan: true }
        ];
      }
      if (variant.circleStyle === 'tracham') {
        return [
          { key: 'heading', label: 'Tiêu đề phía trên', type: 'text' },
          { key: 'priceText', label: 'Mức lãi suất / %', type: 'text', formatPrice: true },
          { key: 'promoLabel', label: 'Chữ bên trái số %', type: 'textarea', rows: 2 },
          { key: 'circleFoot1', label: 'Chú thích 1 (chữ mảnh)', type: 'text' },
          { key: 'circleFoot2', label: 'Chú thích 2 (chữ đậm)', type: 'text', fullSpan: true }
        ];
      }
      return [
        { key: 'circleLine1', label: 'Dòng chữ phía trên', type: 'text' },
        { key: 'circleLine2', label: 'Dòng chữ lớn 1', type: 'text' },
        { key: 'circleLine3', label: 'Dòng chữ lớn 2', type: 'text' },
        { key: 'circleFoot1', label: 'Chú thích 1 (chữ mảnh)', type: 'text' },
        { key: 'circleFoot2', label: 'Chú thích 2 (chữ đậm)', type: 'text', fullSpan: true }
      ];
    }
    if (isOct) {
      const fields = [
        { key: 'heading', label: 'Tiêu đề nổi bật', type: 'text' },
        { key: 'productName', label: 'Tên sản phẩm (Enter xuống dòng)', type: 'textarea', rows: 2 }
      ];
      if (variant.hasOldPrice) {
        fields.push({ key: 'oldPriceText', label: 'Giá gốc (gạch ngang)', type: 'text', formatPrice: true });
      }
      fields.push({ key: 'priceText', label: variant.hasOldPrice ? 'Giá giảm (in đậm)' : 'Mức giá / giảm nổi bật', type: 'text', formatPrice: true });
      if (gsState.showTime) {
        fields.push({ key: 'timeLabel', label: 'Nhãn thời gian', type: 'text' });
        fields.push({ key: 'timeValue', label: 'Khung giờ / ngày áp dụng', type: 'text' });
      }
      return fields;
    }
    return [{ key: 'priceText', label: 'Mức giá', type: 'text', formatPrice: true }];
  }

  function getInlineHotspotsForVariant(v) {
    const variant = v || getActiveVariant();
    const isCircle = isCircleVariant(variant);
    const isBadge = isBadgeVariant(variant);
    const isCard7x10 = isCard7x10Variant(variant);
    const isLaptop = isLaptopHssvVariant(variant);
    const isLaptopKm4 = isLaptopKm4Variant(variant);
    const isGioVang = isGioVangVariant(variant);
    const isPortraitEvent = isRectPortraitVariant(variant) && !isGioVang;
    const isLandscapeSale = isRectLandscapeVariant(variant) && !isLaptop && !isLaptopKm4;
    const isOct = !isRectVariant(variant) && !isCircle;

    if (isGioVang) {
      return [
        { key: 'eventTitle', label: 'Tiêu đề lớn', x: 7, y: 10.0, w: 86, h: 29.0, multiline: true, font: 'bungee', fsRatio: 0.34 },
        { key: 'dateBanner', label: 'Thời gian áp dụng', x: 8, y: 45.2, w: 84, h: 6.4, font: 'bungee', fsRatio: 0.56 },
        { key: 'promoLabel', label: 'Số suất áp dụng', x: 8, y: 52.6, w: 84, h: 9.8, font: 'bungee', fsRatio: 0.54 },
        { key: 'productName', label: 'Tên sản phẩm', x: 8, y: 64.6, w: 84, h: 5.8, font: 'oswald-bold', fsRatio: 0.68 },
        { key: 'oldPriceText', label: 'Giá gốc (gạch ngang)', x: 8, y: 74.5, w: 84, h: 9.2, font: 'bungee', formatPrice: true, autoClear: true, fsRatio: 0.56 },
        { key: 'priceText', label: 'Giá giờ vàng', x: 6, y: 85.2, w: 88, h: 11.4, font: 'bungee', formatPrice: true, autoClear: true, fsRatio: 0.56 }
      ];
    }

    if (isCalligDiamondVariant(variant)) {
      return [
        { key: 'calligText', label: 'Nội dung chữ', x: 18, y: 28, w: 64, h: 44, multiline: true, font: 'callig', fsRatio: 0.34 }
      ];
    }
    if (isDecorVariant(variant)) return [];
    if (isCard7x10) {
      return [
        { key: 'categoryName', label: 'Ngành hàng', x: 3.6, y: 2.3, w: 92.8, h: 7.0, darkBg: true, font: 'avo-bold', fsRatio: 0.56 },
        { key: 'heading', label: 'Tiêu đề', x: 6, y: 13.2, w: 88, h: 14.0, font: 'bungee', fsRatio: 0.62 },
        { key: 'phonePct', label: 'Mức giảm %', x: 4, y: 32.5, w: 92, h: 20.0, font: 'bungee', fsRatio: 0.58 },
        { key: 'productName', label: 'Tên sản phẩm', x: 3.6, y: 58.0, w: 92.8, h: 4.9, font: 'oswald-bold', fsRatio: 0.68 },
        { key: 'oldPriceText', label: 'Giá gốc', x: 6, y: 65.2, w: 88, h: 9.2, font: 'oswald-med', formatPrice: true, autoClear: true, fsRatio: 0.66 },
        { key: 'priceText', label: 'Giá giảm', x: 4, y: 78.2, w: 92, h: 14.5, font: 'bungee', formatPrice: true, autoClear: true, fsRatio: 0.54 },
        { key: 'footnote', label: 'Khuyến mãi / Lưu ý', x: 4, y: 93.6, w: 92, h: 4.8, font: 'oswald-bold', fsRatio: 0.56 }
      ];
    }
    if (isBadge) {
      return [
        { key: 'badgeName', label: 'Tên nhân viên', x: 32, y: 8, w: 66, h: 40, font: 'avo-bold', fsRatio: 0.48 },
        { key: 'badgeDept', label: 'Bộ phận', x: 32, y: 51, w: 66, h: 41, font: 'avo-reg', fsRatio: 0.38 }
      ];
    }
    if (isLaptop) {
      return [
        { key: 'laptopTopTitle', label: 'Tiêu đề ngăn 1', x: 8, y: 3, w: 84, h: 21, multiline: true, font: 'oswald-bold', fsRatio: 0.34 },
        { key: 'laptopTopPrice', label: 'Mức giảm ngăn 1', x: 6, y: 26, w: 88, h: 24, font: 'avo-bold', formatPrice: true, autoClear: true, fsRatio: 0.58 },
        { key: 'laptopBotTitle', label: 'Tiêu đề ngăn 2', x: 8, y: 56, w: 84, h: 15, multiline: true, font: 'oswald-bold', fsRatio: 0.42 },
        { key: 'priceText', label: 'Mức giảm ngăn 2', x: 5, y: 72, w: 90, h: 24, font: 'avo-bold', formatPrice: true, autoClear: true, fsRatio: 0.52 }
      ];
    }
    if (isLaptopKm4) {
      return [
        { key: 'heading', label: 'Tiêu đề lớn', x: 14, y: 2, w: 72, h: 16.5, darkBg: true, font: 'bungee', fsRatio: 0.52 },
        { key: 'kmBox1', label: 'Ô khuyến mãi 1', x: 4, y: 21.5, w: 45, h: 36, multiline: true, font: 'avo-bold', fsRatio: 0.22 },
        { key: 'kmBox2', label: 'Ô khuyến mãi 2', x: 51, y: 21.5, w: 45, h: 36, multiline: true, font: 'avo-bold', fsRatio: 0.22 },
        { key: 'kmBox3', label: 'Ô khuyến mãi 3', x: 4, y: 59.5, w: 45, h: 36, multiline: true, font: 'avo-bold', fsRatio: 0.22 },
        { key: 'kmBox4', label: 'Ô khuyến mãi 4', x: 51, y: 59.5, w: 45, h: 36, multiline: true, font: 'avo-bold', fsRatio: 0.22 }
      ];
    }
    if (isPortraitEvent) {
      return [
        { key: 'eventTitle', label: 'Tiêu đề sự kiện', x: 7, y: 9.0, w: 86, h: 22.0, multiline: true, font: 'bungee', fsRatio: 0.34 },
        { key: 'dateBanner', label: 'Ngày áp dụng', x: 6, y: 32.9, w: 88, h: 6.5, darkBg: true, font: 'avo-bold', fsRatio: 0.46 },
        { key: 'categoryName', label: 'Tên ngành hàng', x: 6, y: 42.0, w: 88, h: 7.2, font: 'avo-bold', fsRatio: 0.48 },
        { key: 'promoLabel', label: 'Chữ bên trái', x: 6, y: 66.0, w: 28, h: 22.0, multiline: true, font: 'bungee', fsRatio: 0.28 },
        { key: 'priceText', label: 'Mức giảm', x: 35, y: 54.0, w: 59, h: 36.0, font: 'bungee', formatPrice: true, autoClear: true, fsRatio: 0.48 },
        { key: 'footnote', label: 'Chú thích', x: 5, y: 92.5, w: 90, h: 4.8, font: 'avo-bold', fsRatio: 0.46 }
      ];
    }
    if (isLandscapeSale) {
      return [
        { key: 'eventTitle', label: 'Tiêu đề sự kiện', x: 6, y: 5.5, w: 88, h: 13.5, font: 'bungee', fsRatio: 0.56 },
        { key: 'heading', label: 'Tiêu đề khung', x: 15, y: 26.0, w: 70, h: 22.5, font: 'bungee', fsRatio: 0.56 },
        { key: 'priceText', label: 'Mức giá', x: 4, y: 56.0, w: 92, h: 37.0, font: 'bungee', formatPrice: true, autoClear: true, fsRatio: 0.50 }
      ];
    }
    if (isCircle) {
      if (variant.circleStyle === 'hoantien') {
        return [
          { key: 'circleLine1', label: 'Dòng trên', x: 20, y: 30, w: 60, h: 14, font: 'bungee', fsRatio: 0.62 },
          { key: 'circleLine2', label: 'Dòng giữa', x: 14, y: 45, w: 72, h: 17, font: 'bungee', fsRatio: 0.62 },
          { key: 'circleSub', label: 'Dòng dưới', x: 16, y: 63, w: 68, h: 16, multiline: true, font: 'bungee', fsRatio: 0.34 }
        ];
      }
      if (variant.circleStyle === 'tracham') {
        return [
          { key: 'heading', label: 'Tiêu đề', x: 16, y: 24, w: 68, h: 11, font: 'bungee', fsRatio: 0.62 },
          { key: 'promoLabel', label: 'Lãi suất', x: 14, y: 45, w: 24, h: 24, multiline: true, font: 'bungee', fsRatio: 0.30 },
          { key: 'priceText', label: 'Mức %', x: 39, y: 38, w: 46, h: 35, font: 'bungee', formatPrice: true, autoClear: true, fsRatio: 0.54 },
          { key: 'circleFoot1', label: 'Chú thích 1', x: 20, y: 77, w: 60, h: 5.2, font: 'avo-reg', fsRatio: 0.56 },
          { key: 'circleFoot2', label: 'Chú thích 2', x: 18, y: 82.5, w: 64, h: 5.5, font: 'avo-bold', fsRatio: 0.56 }
        ];
      }
      return [
        { key: 'circleLine1', label: 'Dòng 1', x: 16, y: 25, w: 68, h: 11, font: 'bungee', fsRatio: 0.62 },
        { key: 'circleLine2', label: 'Dòng 2', x: 16, y: 38, w: 68, h: 17, font: 'bungee', fsRatio: 0.62 },
        { key: 'circleLine3', label: 'Dòng 3', x: 12, y: 56, w: 76, h: 17, font: 'bungee', fsRatio: 0.62 },
        { key: 'circleFoot1', label: 'Chú thích 1', x: 20, y: 77, w: 60, h: 5.2, font: 'avo-reg', fsRatio: 0.56 },
        { key: 'circleFoot2', label: 'Chú thích 2', x: 18, y: 82.5, w: 64, h: 5.5, font: 'avo-bold', fsRatio: 0.56 }
      ];
    }
    if (isOct) {
      const list = [
        { key: 'heading', label: 'Tiêu đề', x: 20, y: 20.5, w: 60, h: 8.5, font: 'avo-bold', fsRatio: 0.62 },
        { key: 'productName', label: 'Tên sản phẩm', x: 15, y: 30.2, w: 70, h: 8.4, multiline: true, font: 'impact', fsRatio: 0.54 }
      ];
      if (variant.hasOldPrice) {
        list.push({
          key: 'oldPriceText', label: 'Giá gốc', x: 14, y: 39.5, w: 72, h: 11.5,
          font: variant.priceStyle === 'strike_condensed' ? 'oswald-med' : 'avo-reg',
          formatPrice: true, autoClear: true, fsRatio: 0.60
        });
        list.push({
          key: 'priceText', label: 'Giá giảm', x: 10, y: 52.0, w: 80, h: 14.5,
          font: variant.priceStyle === 'strike_condensed' ? 'oswald-bold' : 'avo-bold',
          formatPrice: true, autoClear: true, fsRatio: 0.58
        });
      } else {
        list.push({
          key: 'priceText', label: 'Mức giá', x: 10, y: 41.0, w: 80, h: 24.0,
          font: 'avo-bold', formatPrice: true, autoClear: true, fsRatio: 0.54
        });
      }
      if (gsState.showTime) {
        list.push({ key: 'timeLabel', label: 'Nhãn thời gian', x: 24, y: 78.0, w: 52, h: 4.5, font: 'avo-reg', fsRatio: 0.58 });
        list.push({ key: 'timeValue', label: 'Khung giờ', x: 26, y: 83.0, w: 48, h: 4.5, font: 'avo-reg', fsRatio: 0.58 });
      }
      return list;
    }
    return [{ key: 'priceText', label: 'Mức giá', x: 10, y: 35, w: 80, h: 30, font: 'avo-bold', formatPrice: true, autoClear: true, fsRatio: 0.55 }];
  }

  function mapHotspotToSlotCoords(spot, rotate90, rotateDir) {
    if (!rotate90) {
      return { left: spot.x, top: spot.y, width: spot.w, height: spot.h, rotated: false };
    }
    if (rotateDir === -1) {
      // 90 deg CCW: (u, v) -> (v, 100 - u)
      return { left: spot.y, top: 100 - (spot.x + spot.w), width: spot.h, height: spot.w, rotated: true };
    }
    // 90 deg CW: (u, v) -> (100 - v, u)
    return { left: 100 - (spot.y + spot.h), top: spot.x, width: spot.h, height: spot.w, rotated: true };
  }

  function getGsActiveSizeMm() {
    const v = getActiveVariant();
    if (isRectVariant(v)) {
      const spec = getGsLayoutSpec();
      return Math.max(spec.slotW, spec.slotH);
    }
    const k = GS_LAYOUT_SPECS[gsState.perPage] ? gsState.perPage : 2;
    const spec = GS_LAYOUT_SPECS[k];
    return clampInt(gsState.sizeByLayout[k], spec.minMm, spec.maxMm, spec.defaultSizeMm);
  }

  function getGsActiveSlotDims() {
    const v = getActiveVariant();
    if (isRectVariant(v)) {
      const spec = getGsLayoutSpec();
      return { wMm: spec.slotW, hMm: spec.slotH, rotate90: !!spec.rotate90 };
    }
    const sz = getGsActiveSizeMm();
    return { wMm: sz, hMm: sz, rotate90: false };
  }

  function buildGsFileSlug() {
    const v = getActiveVariant();
    if (isCalligDiamondVariant(v)) {
      if (isUsingOriginalCalligArtwork(gsState, v)) return v.fileSlug || 'ChuXuan';
      const joined = getCleanCalligLines(gsState).join('_');
      const asciiCallig = joined
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      return (asciiCallig || v.fileSlug || 'ChuXuan').slice(0, 28);
    }
    if (isDecorVariant(v)) return v.fileSlug || 'TrangTri_TraiTim';
    const primary = isBadgeVariant(v)
      ? `${gsState.badgeName || 'Ten'}_${gsState.badgeDept || 'BoPhan'}`
      : (isCard7x10Variant(v)
        ? `${gsState.categoryName || 'DienThoai'}_${gsState.productName || ''}`
        : (isLaptopKm4Variant(v)
          ? `Laptop_KM_${gsState.heading || 'KhuyenMai'}`
          : (isLaptopHssvVariant(v)
            ? `Laptop_${gsState.laptopTopPrice || ''}_${gsState.priceText || ''}`
            : (isCircleVariant(v)
              ? (v.circleStyle === 'tracham' ? `${gsState.heading || 'TraCham'}_${gsState.priceText || ''}` : `${gsState.circleLine1 || ''}_${gsState.circleLine2 || ''}`)
              : (isGioVangVariant(v)
                ? (gsState.productName || gsState.eventTitle || 'GioVang')
                : (isRectPortraitVariant(v)
                  ? (gsState.categoryName || gsState.eventTitle || 'Event')
                  : (isRectLandscapeVariant(v) ? (gsState.heading || gsState.eventTitle || 'Sale') : (gsState.productName || gsState.heading || 'Sticker'))))))));
    const raw = (isBadgeVariant(v) || isCircleVariant(v) || isLaptopHssvVariant(v) || isLaptopKm4Variant(v)) ? primary : `${primary}_${gsState.priceText || ''}`;
    const ascii = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return (ascii || 'Sticker').slice(0, 32);
  }

  // --------------------------------------------------------------------------
  // 3. 2000x2000 OCTAGON CANVAS COMPOSITOR (4 VARIANTS — 100% EXACT FONTS)
  // --------------------------------------------------------------------------

  function loadGsImage(url) {
    if (gsImgCache[url]) return Promise.resolve(gsImgCache[url]);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        gsImgCache[url] = img;
        resolve(img);
      };
      img.onerror = () => reject(new Error('Không tải được khung Sticker: ' + url));
      img.src = url;
    });
  }

  async function ensureGsFontsLoaded(sampleStr) {
    try {
      if (document.fonts && typeof document.fonts.load === 'function') {
        const s = sampleStr || 'NGÀY SALE SẬP SÀN ĐỒNG GIÁ GIÁ SỐC GIẢM SỐC TÊN SẢN PHẨM 000.000Đ -00% THỜI GIAN ÁP DỤNG';
        await Promise.race([
          Promise.all([
            document.fonts.load('700 120px "UTM Avo"', s),
            document.fonts.load('400 120px "UTM Avo"', s),
            document.fonts.load('400 120px "UTM Impact"', s),
            document.fonts.load('500 120px "Oswald"', s),
            document.fonts.load('700 120px "Oswald"', s),
            document.fonts.load('400 120px "Bungee"', s)
          ]),
          new Promise(res => setTimeout(res, 1800))
        ]);
      }
    } catch (e) { }
  }

  function traceOctagonPath(ctx, cx, cy, radius) {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = -Math.PI / 2 + k * (Math.PI / 4);
      const x = cx + radius * Math.cos(ang);
      const y = cy + radius * Math.sin(ang);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function measureTextWidthSafe(ctx, text, fallbackPx) {
    const m = ctx.measureText(text);
    return (m && typeof m.width === 'number' && m.width > 0) ? m.width : (text.length * fallbackPx * 0.56);
  }

  function fitSingleLineFontSize(ctx, text, fontBuilder, maxW, maxFs, minFs, extraTrackPx) {
    let fs = maxFs;
    const chars = Array.from(text);
    while (fs > minFs) {
      ctx.font = fontBuilder(fs);
      let w = measureTextWidthSafe(ctx, text, fs);
      if (extraTrackPx && chars.length > 1) {
        w += extraTrackPx * (chars.length - 1);
      }
      if (w <= maxW) break;
      fs = Math.max(minFs, Math.floor(fs * Math.min(0.95, maxW / w)));
    }
    return fs;
  }

  function drawTrackedText(ctx, text, centerX, centerY, trackPx, strokeW) {
    const chars = Array.from(text);
    if (!trackPx || chars.length <= 1) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (strokeW > 0) {
        ctx.lineWidth = strokeW;
        ctx.lineJoin = 'round';
        ctx.strokeText(text, centerX, centerY);
      }
      ctx.fillText(text, centerX, centerY);
      return;
    }

    const widths = chars.map(ch => measureTextWidthSafe(ctx, ch, 100));
    const totalW = widths.reduce((a, b) => a + b, 0) + trackPx * (chars.length - 1);
    let curX = centerX - totalW / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (strokeW > 0) {
      ctx.lineWidth = strokeW;
      ctx.lineJoin = 'round';
    }
    for (let i = 0; i < chars.length; i++) {
      const cx = curX + widths[i] / 2;
      if (strokeW > 0) ctx.strokeText(chars[i], cx, centerY);
      ctx.fillText(chars[i], cx, centerY);
      curX += widths[i] + trackPx;
    }
  }

  function drawStrikePrice(ctx, text, centerY, fontBuilder, maxW, maxFs, minFs) {
    const clean = String(text || '').trim();
    if (!clean) return;
    const fs = fitSingleLineFontSize(ctx, clean, fontBuilder, maxW, maxFs, minFs, 0);
    ctx.font = fontBuilder(fs);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, 1000, centerY);

    // Thanh gạch ngang sắc nét vươn nhẹ ra 2 bên giống 100% ảnh mẫu
    const tw = measureTextWidthSafe(ctx, clean, fs);
    const overhang = Math.round(fs * 0.28);
    const barH = Math.max(12, Math.round(fs * 0.095));
    const barY = Math.round(centerY - barH / 2);
    ctx.fillRect(Math.round(1000 - tw / 2 - overhang), barY, Math.round(tw + overhang * 2), barH);
  }

  function drawPercentPrice(ctx, text, centerY, userScale) {
    const clean = String(text || '').trim();
    if (!clean) return;
    const hasTrailingPct = clean.length > 1 && clean.endsWith('%');

    if (!hasTrailingPct) {
      const maxPriceW = Math.min(1540, Math.round(1400 * userScale));
      const baseMaxFs = Math.min(600, Math.round(540 * userScale));
      const f = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
      const fs = fitSingleLineFontSize(ctx, clean, f, maxPriceW, baseMaxFs, 120, 10);
      ctx.font = f(fs);
      drawTrackedText(ctx, clean, 1000, centerY, 10, Math.max(4, Math.round(fs * 0.036)));
      return;
    }

    const mainPart = clean.slice(0, -1);
    const pctRatio = 0.60;
    const maxW = Math.min(1560, Math.round(1420 * userScale));
    let mainFs = Math.min(620, Math.round(570 * userScale));
    const f = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;

    while (mainFs > 140) {
      const pctFs = Math.round(mainFs * pctRatio);
      ctx.font = f(mainFs);
      const wMain = measureTextWidthSafe(ctx, mainPart, mainFs);
      ctx.font = f(pctFs);
      const wPct = measureTextWidthSafe(ctx, '%', pctFs);
      const totalW = wMain + 12 + wPct;
      if (totalW <= maxW) break;
      mainFs = Math.max(140, Math.floor(mainFs * Math.min(0.95, maxW / totalW)));
    }

    const pctFs = Math.round(mainFs * pctRatio);
    ctx.font = f(mainFs);
    const wMain = measureTextWidthSafe(ctx, mainPart, mainFs);
    ctx.font = f(pctFs);
    const wPct = measureTextWidthSafe(ctx, '%', pctFs);
    const gap = 12;
    const totalW = wMain + gap + wPct;
    const startX = 1000 - totalW / 2;
    // Đặt baseline chung cho cả "-00" và "%" để dấu % căn đáy đúng 100% ảnh mẫu!
    const baselineY = Math.round(centerY + mainFs * 0.34);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';

    ctx.font = f(mainFs);
    const mainStroke = Math.max(6, Math.round(mainFs * 0.044));
    ctx.lineWidth = mainStroke;
    ctx.strokeText(mainPart, startX, baselineY);
    ctx.fillText(mainPart, startX, baselineY);

    ctx.font = f(pctFs);
    const pctStroke = Math.max(4, Math.round(pctFs * 0.04));
    ctx.lineWidth = pctStroke;
    ctx.strokeText('%', startX + wMain + gap, baselineY);
    ctx.fillText('%', startX + wMain + gap, baselineY);
  }

  function drawOpticallyCenteredText(ctx, text, cx, cy, scaleX) {
    if (!text) return;
    const sx = scaleX || 1;
    ctx.save();
    ctx.translate(cx, cy);
    if (Math.abs(sx - 1) > 0.004) ctx.scale(sx, 1);
    ctx.textAlign = 'center';
    const m = ctx.measureText(text);
    if (
      m &&
      typeof m.actualBoundingBoxAscent === 'number' &&
      typeof m.actualBoundingBoxDescent === 'number' &&
      (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) > 0
    ) {
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    } else {
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 0);
    }
    ctx.restore();
  }

  function fitScaledFontSize(ctx, text, fontBuilder, maxW, maxFs, minFs, scaleX) {
    const sx = scaleX || 1;
    let fs = maxFs;
    while (fs > minFs) {
      ctx.font = fontBuilder(fs);
      const w = measureTextWidthSafe(ctx, text, fs) * sx;
      if (w <= maxW) break;
      fs = Math.max(minFs, Math.floor(fs * Math.min(0.95, maxW / w)));
    }
    return fs;
  }

  function rotateCanvas90Cw(srcCanvas, dir) {
    const sign = dir === -1 ? -1 : 1;
    const out = document.createElement('canvas');
    out.width = srcCanvas.height;
    out.height = srcCanvas.width;
    const octx = out.getContext('2d');
    octx.clearRect(0, 0, out.width, out.height);
    octx.save();
    octx.translate(out.width / 2, out.height / 2);
    if (typeof octx.rotate === 'function') {
      octx.rotate(sign * (Math.PI / 2));
    }
    octx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    octx.restore();
    return out;
  }

  // --------------------------------------------------------------------------
  // 3B. RENDERER NHÓM NGÀY SALE SẬP SÀN DỌC (EVENT 10% / EVENT 5% — 1414×2000)
  // --------------------------------------------------------------------------

  function drawEventPortraitCanvas(canvas, brandBarImg) {
    const W = GS_RECT_PORTRAIT_W;
    const H = GS_RECT_PORTRAIT_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const bungeeFont = (fs) => `400 ${fs}px "Bungee", "UTM Impact", "Montserrat", sans-serif`;
    const avoBoldFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;

    // 1. Viền khung chữ nhật đen sắc nét sát mép ngoài (cắt viền nét đứt cách đúng 2mm)
    const borderW = 11;
    ctx.strokeStyle = INK;
    ctx.lineWidth = borderW;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(borderW / 2, borderW / 2, W - borderW, H - borderW);
    }

    // 2. Thanh logo thegioididong.com | Điện máy XANH ở trên cùng
    if (gsState.showBrandBar && brandBarImg) {
      const barW = 720;
      const barH = Math.round(barW * 136 / 1220);
      ctx.drawImage(brandBarImg, Math.round((W - barW) / 2), 58, barW, barH);
    }

    // 3. Tiêu đề sự kiện 2 dòng (mặc định "NGÀY SALE" / "SẬP SÀN") — mặc định IN HOA
    ctx.fillStyle = INK;
    const titleLines = String(gsState.eventTitle || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);

    if (titleLines.length >= 2) {
      const fs1 = fitScaledFontSize(ctx, titleLines[0], bungeeFont, 1080, 146, 56, 0.86);
      ctx.font = bungeeFont(fs1);
      drawOpticallyCenteredText(ctx, titleLines[0], W / 2, 260, 0.86);

      const fs2 = fitScaledFontSize(ctx, titleLines[1], bungeeFont, 1210, 245, 76, 0.88);
      ctx.font = bungeeFont(fs2);
      drawOpticallyCenteredText(ctx, titleLines[1], W / 2, 488, 0.88);
    } else if (titleLines.length === 1) {
      const fsSingle = fitScaledFontSize(ctx, titleLines[0], bungeeFont, 1210, 210, 72, 0.88);
      ctx.font = bungeeFont(fsSingle);
      drawOpticallyCenteredText(ctx, titleLines[0], W / 2, 390, 0.88);
    }

    // 4. Thanh ngày áp dụng nền đen chữ trắng ("DUY NHẤT 0 NGÀY TỪ 00/00 - 00/00")
    const bx0 = 86;
    const bw = W - bx0 * 2;
    const dateText = toUpperVi(gsState.dateBanner);
    if (dateText) {
      const by0 = 658;
      const bh = 130;
      ctx.fillStyle = INK;
      ctx.fillRect(bx0, by0, bw, bh);

      const fsDate = fitScaledFontSize(ctx, dateText, avoBoldFont, bw - 82, 54, 24, 0.92);
      ctx.font = avoBoldFont(fsDate);
      ctx.fillStyle = '#FFFFFF';
      drawOpticallyCenteredText(ctx, dateText, W / 2, by0 + bh / 2, 0.92);
    }

    // 5. Khung Tên Ngành Hàng viền đen + dải chân đen đậm tạo khối 3D
    const catText = toUpperVi(gsState.categoryName);
    if (catText) {
      const cy0 = 840;
      const ch = 144;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 9;
      if (typeof ctx.strokeRect === 'function') {
        ctx.strokeRect(bx0, cy0, bw, ch);
      }
      ctx.fillStyle = INK;
      ctx.fillRect(bx0 - 4, cy0 + ch - 2, bw + 8, 32);

      const fsCat = fitScaledFontSize(ctx, catText, avoBoldFont, bw - 90, 62, 26, 0.95);
      ctx.font = avoBoldFont(fsCat);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, catText, W / 2, cy0 + ch / 2, 0.95);
    }

    // 6. Vùng trung tâm: GIẢM THÊM (2 dòng căn đáy) + số 10% / 5% cỡ đại (dấu % chồng mép phải có viền tách)
    const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
    const priceClean = toUpperVi(gsState.priceText);
    const promoLines = String(gsState.promoLabel || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);

    const baselineY = 1785;
    if (priceClean) {
      const hasPct = priceClean.length > 1 && priceClean.endsWith('%');
      const mainNum = hasPct ? priceClean.slice(0, -1) : priceClean;

      // Tính chiều rộng khối chữ "GIẢM / THÊM" bên trái
      const lblScaleX = 0.84;
      let lblFs = Math.round(132 * Math.min(1.06, Math.max(0.85, userScale)));
      let lblW = 0;
      if (promoLines.length > 0) {
        promoLines.forEach(line => {
          lblFs = Math.min(lblFs, fitScaledFontSize(ctx, line, bungeeFont, 320, lblFs, 48, lblScaleX));
        });
        ctx.font = bungeeFont(lblFs);
        promoLines.forEach(line => {
          lblW = Math.max(lblW, measureTextWidthSafe(ctx, line, lblFs) * lblScaleX);
        });
      }

      const gapLbl = lblW > 0 ? 22 : 0;
      const availHeroW = (W - 148) - lblW - gapLbl;
      const numScaleX = mainNum.length <= 1 ? 0.78 : (mainNum.length === 2 ? 0.72 : 0.66);
      const pctScaleX = 0.84;
      const pctRatio = 0.45;
      let numFs = Math.min(860, Math.round((mainNum.length <= 1 ? 820 : 790) * userScale));

      while (numFs > 200) {
        ctx.font = bungeeFont(numFs);
        const wNum = measureTextWidthSafe(ctx, mainNum, numFs) * numScaleX;
        let wPctEff = 0;
        if (hasPct) {
          const pFs = Math.round(numFs * pctRatio);
          ctx.font = bungeeFont(pFs);
          const wPct = measureTextWidthSafe(ctx, '%', pFs) * pctScaleX;
          wPctEff = wPct * 0.72; // 28% chồng nhẹ vào góc phải của số 0 / số 5 chuẩn ảnh mẫu
        }
        if (wNum + wPctEff <= availHeroW) break;
        numFs = Math.max(200, Math.floor(numFs * Math.min(0.95, availHeroW / (wNum + wPctEff))));
      }

      ctx.font = bungeeFont(numFs);
      const wNum = measureTextWidthSafe(ctx, mainNum, numFs) * numScaleX;
      const pctFs = Math.round(numFs * pctRatio);
      let wPct = 0;
      let overlapPx = 0;
      if (hasPct) {
        ctx.font = bungeeFont(pctFs);
        wPct = measureTextWidthSafe(ctx, '%', pctFs) * pctScaleX;
        overlapPx = Math.round(wPct * 0.28);
      }

      const totalHeroW = lblW + gapLbl + wNum + (hasPct ? (wPct - overlapPx) : 0);
      const startX = (W - totalHeroW) / 2;

      // Vẽ GIẢM / THÊM căn phải sát bên trái con số, căn đáy chung baselineY
      if (promoLines.length > 0) {
        const lblRightX = startX + lblW;
        ctx.fillStyle = INK;
        ctx.font = bungeeFont(lblFs);
        const lineStep = Math.round(lblFs * 0.94);
        promoLines.forEach((line, idx) => {
          const fromBottom = promoLines.length - 1 - idx;
          const ly = baselineY - fromBottom * lineStep;
          ctx.save();
          ctx.translate(lblRightX, ly);
          ctx.scale(lblScaleX, 1);
          ctx.textAlign = 'right';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(line, 0, 0);
          ctx.restore();
        });
      }

      // Vẽ con số chính cỡ đại (10 / 5)
      const numX = startX + lblW + gapLbl;
      ctx.save();
      ctx.translate(numX, baselineY);
      ctx.scale(numScaleX, 1);
      ctx.font = bungeeFont(numFs);
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(mainNum, 0, 0);
      ctx.restore();

      // Vẽ dấu % chồng nhẹ mép phải với viền tách trong suốt (knockout halo) chuẩn 100% ảnh mẫu
      if (hasPct) {
        const pctX = numX + wNum - overlapPx;
        ctx.save();
        ctx.translate(pctX, baselineY);
        ctx.scale(pctScaleX, 1);
        ctx.font = bungeeFont(pctFs);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(34, Math.round(pctFs * 0.14));
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = INK;
        ctx.strokeText('%', 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = INK;
        ctx.fillText('%', 0, 0);
        ctx.restore();
      }
    }

    // 7. Dòng chú thích nhỏ dưới cùng
    const footText = toUpperVi(gsState.footnote);
    if (footText) {
      const fsFoot = fitScaledFontSize(ctx, footText, avoBoldFont, W - 120, 44, 20, 0.92);
      ctx.font = avoBoldFont(fsFoot);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, footText, W / 2, 1898, 0.92);
    }
  }

  // --------------------------------------------------------------------------
  // 3B-2. RENDERER GIỜ VÀNG GIÁ SỐC (DỌC 1414×2000 — 2 STICKER A5 / A4 & 1 STICKER A4 ĐỨNG)
  // --------------------------------------------------------------------------

  function drawGioVangCanvas(canvas, brandBarImg) {
    const W = GS_RECT_PORTRAIT_W;
    const H = GS_RECT_PORTRAIT_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const bungeeFont = (fs) => `400 ${fs}px "Bungee", "UTM Impact", "Montserrat", sans-serif`;
    const oswaldBoldFont = (fs) => `700 ${fs}px "Oswald", "UTM Impact", "Montserrat", sans-serif`;

    // 1. Viền khung chữ nhật đen sắc nét sát mép ngoài (cắt viền nét đứt cách đúng 2mm)
    const borderW = 12;
    ctx.strokeStyle = INK;
    ctx.lineWidth = borderW;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(borderW / 2, borderW / 2, W - borderW, H - borderW);
    }

    // 2. Thanh logo thegioididong.com | Điện máy XANH ở trên cùng
    if (gsState.showBrandBar && brandBarImg) {
      const barW = 622;
      const barH = Math.round(barW * 136 / 1220);
      ctx.drawImage(brandBarImg, Math.round((W - barW) / 2), 74, barW, barH);
    }

    // 3. Tiêu đề lớn 2 dòng mặc định "GIỜ VÀNG" / "GIÁ SỐC" (khớp chính xác 100% tỷ lệ ảnh mẫu)
    ctx.fillStyle = INK;
    const titleLines = String(gsState.eventTitle || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);

    if (titleLines.length >= 2) {
      const fs1 = fitScaledFontSize(ctx, titleLines[0], bungeeFont, 1180, 212, 64, 0.94);
      ctx.font = bungeeFont(fs1);
      drawOpticallyCenteredText(ctx, titleLines[0], W / 2, 294, 0.94);

      const fs2 = fitScaledFontSize(ctx, titleLines[1], bungeeFont, 1260, 304, 80, 0.94);
      ctx.font = bungeeFont(fs2);
      drawOpticallyCenteredText(ctx, titleLines[1], W / 2, 616, 0.94);
    } else if (titleLines.length === 1) {
      const fsSingle = fitScaledFontSize(ctx, titleLines[0], bungeeFont, 1250, 256, 76, 0.94);
      ctx.font = bungeeFont(fsSingle);
      drawOpticallyCenteredText(ctx, titleLines[0], W / 2, 460, 0.94);
    }

    // 4. Khung 2 ngăn giữa (trên: Thời gian + Số suất; dưới: Tên sản phẩm + dải chân đen dày)
    const bx0 = 84;
    const bw = W - bx0 * 2;
    const by0 = 868;
    const topH = 425;
    const botH = 119;
    const stripH = 32;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(bx0, by0, bw, topH + botH);
    }
    ctx.fillStyle = INK;
    // Đường kẻ ngăn cách ngang giữa ngăn trên và ngăn tên sản phẩm
    ctx.fillRect(bx0, by0 + topH - 5, bw, 10);
    // Dải chân đen dày phía dưới khung
    ctx.fillRect(bx0 - 5, by0 + topH + botH - 2, bw + 10, stripH);

    const dateText = toUpperVi(gsState.dateBanner);
    const quotaText = String(gsState.promoLabel || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .join(' ');

    if (dateText && quotaText) {
      const fsDate = fitScaledFontSize(ctx, dateText, bungeeFont, bw - 92, 96, 30, 0.96);
      ctx.font = bungeeFont(fsDate);
      drawOpticallyCenteredText(ctx, dateText, W / 2, by0 + 92, 0.96);

      const fsQuota = fitScaledFontSize(ctx, quotaText, bungeeFont, bw - 76, 166, 42, 0.97);
      ctx.font = bungeeFont(fsQuota);
      drawOpticallyCenteredText(ctx, quotaText, W / 2, by0 + 286, 0.97);
    } else if (dateText || quotaText) {
      const onlyTxt = dateText || quotaText;
      const fsOnly = fitScaledFontSize(ctx, onlyTxt, bungeeFont, bw - 80, 148, 40, 0.96);
      ctx.font = bungeeFont(fsOnly);
      drawOpticallyCenteredText(ctx, onlyTxt, W / 2, by0 + topH / 2, 0.96);
    }

    // Ngăn dưới: Tên sản phẩm (font Oswald đậm cao khớp 100% ảnh mẫu)
    const prodLines = String(gsState.productName || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);
    const prodCy = by0 + topH + botH / 2;
    if (prodLines.length >= 2) {
      const fsP2 = Math.min(
        fitScaledFontSize(ctx, prodLines[0], oswaldBoldFont, bw - 84, 40, 20, 0.89),
        fitScaledFontSize(ctx, prodLines[1], oswaldBoldFont, bw - 84, 40, 20, 0.89)
      );
      ctx.font = oswaldBoldFont(fsP2);
      drawOpticallyCenteredText(ctx, prodLines[0], W / 2, prodCy - 22, 0.89);
      drawOpticallyCenteredText(ctx, prodLines[1], W / 2, prodCy + 24, 0.89);
    } else if (prodLines.length === 1) {
      const fsProd = fitScaledFontSize(ctx, prodLines[0], oswaldBoldFont, bw - 84, 58, 24, 0.89);
      ctx.font = oswaldBoldFont(fsProd);
      drawOpticallyCenteredText(ctx, prodLines[0], W / 2, prodCy + 2, 0.89);
    }

    // 5. Vùng giá phía dưới: Giá gốc gạch ngang + Giá giờ vàng cỡ đại (font Bungee khớp 100% ảnh mẫu)
    const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
    const oldClean = toUpperVi(gsState.oldPriceText);
    const saleClean = toUpperVi(gsState.priceText);

    if (oldClean && saleClean) {
      const oldScaleX = 0.83;
      const oldCy = 1591;
      const oldFs = fitScaledFontSize(ctx, oldClean, bungeeFont, W - 220, Math.round(177 * userScale), 56, oldScaleX);
      ctx.font = bungeeFont(oldFs);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, oldClean, W / 2, oldCy, oldScaleX);

      // Đường gạch ngang đen đậm xuyên giữa giá gốc, nhô đều 2 đầu
      const oldVisW = measureTextWidthSafe(ctx, oldClean, oldFs) * oldScaleX;
      const strikeH = Math.max(12, Math.round(oldFs * 0.115));
      const strikePad = Math.max(38, Math.round(oldFs * 0.33));
      const strikeW = Math.min(W - 110, oldVisW + strikePad * 2);
      ctx.fillRect(Math.round((W - strikeW) / 2), Math.round(oldCy - strikeH / 2), Math.round(strikeW), strikeH);

      const saleScaleX = 0.81;
      const saleCy = 1818;
      const saleFs = fitScaledFontSize(ctx, saleClean, bungeeFont, W - 140, Math.round(232 * userScale), 70, saleScaleX);
      ctx.font = bungeeFont(saleFs);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, saleClean, W / 2, saleCy, saleScaleX);
    } else if (saleClean) {
      const saleScaleX = 0.81;
      const saleFs = fitScaledFontSize(ctx, saleClean, bungeeFont, W - 140, Math.round(252 * userScale), 74, saleScaleX);
      ctx.font = bungeeFont(saleFs);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, saleClean, W / 2, 1710, saleScaleX);
    } else if (oldClean) {
      const oldScaleX = 0.83;
      const oldCy = 1710;
      const oldFs = fitScaledFontSize(ctx, oldClean, bungeeFont, W - 220, Math.round(196 * userScale), 60, oldScaleX);
      ctx.font = bungeeFont(oldFs);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, oldClean, W / 2, oldCy, oldScaleX);
      const oldVisW = measureTextWidthSafe(ctx, oldClean, oldFs) * oldScaleX;
      const strikeH = Math.max(12, Math.round(oldFs * 0.115));
      const strikePad = Math.max(38, Math.round(oldFs * 0.33));
      const strikeW = Math.min(W - 110, oldVisW + strikePad * 2);
      ctx.fillRect(Math.round((W - strikeW) / 2), Math.round(oldCy - strikeH / 2), Math.round(strikeW), strikeH);
    }
  }

  // --------------------------------------------------------------------------
  // 3C. RENDERER NHÓM NGÀY SALE SẬP SÀN NGANG (ĐỒNG GIÁ / GIÁ SỐC — 2000×1414)
  // --------------------------------------------------------------------------

  function drawSaleLandscapeCanvas(canvas, brandBarImg, v) {
    const W = GS_RECT_LANDSCAPE_W;
    const H = GS_RECT_LANDSCAPE_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const bungeeFont = (fs) => `400 ${fs}px "Bungee", "UTM Impact", "Montserrat", sans-serif`;

    // 1. Viền khung chữ nhật đen sắc nét sát mép ngoài
    const borderW = 11;
    ctx.strokeStyle = INK;
    ctx.lineWidth = borderW;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(borderW / 2, borderW / 2, W - borderW, H - borderW);
    }

    // 2. Dòng tiêu đề sự kiện trên cùng ("NGÀY SALE SẬP SÀN")
    ctx.fillStyle = INK;
    const topEvent = toUpperVi(String(gsState.eventTitle || '').replace(/\r?\n+/g, ' '));
    if (topEvent) {
      const fsTop = fitScaledFontSize(ctx, topEvent, bungeeFont, 1700, 146, 54, 0.84);
      ctx.font = bungeeFont(fsTop);
      drawOpticallyCenteredText(ctx, topEvent, W / 2, 174, 0.84);
    }

    // 3. Khung giữa (ĐỒNG GIÁ / GIÁ SỐC) + chân đen đậm + thanh logo đè giữa viền trên
    const bx0 = 290;
    const bw = W - bx0 * 2;
    const by0 = 326;
    const bh = 360;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(bx0, by0, bw, bh);
    }
    ctx.fillStyle = INK;
    ctx.fillRect(bx0 - 5, by0 + bh - 2, bw + 10, 38);

    // Thanh logo TGDD | ĐMX nằm cắt ngang chính giữa viền trên khung (xóa nền trong suốt phía sau)
    if (gsState.showBrandBar && brandBarImg) {
      const barW = 600;
      const barH = Math.round(barW * 136 / 1220);
      const barX = Math.round((W - barW) / 2);
      const barY = Math.round(by0 - barH / 2);
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = INK;
      ctx.fillRect(barX - 18, barY - 10, barW + 36, barH + 20);
      ctx.restore();
      ctx.drawImage(brandBarImg, barX, barY, barW, barH);
    }

    // Tiêu đề lớn bên trong khung ("ĐỒNG GIÁ" / "GIÁ SỐC")
    const boxHead = toUpperVi(gsState.heading);
    if (boxHead) {
      const fsBox = fitScaledFontSize(ctx, boxHead, bungeeFont, bw - 130, 238, 76, 0.86);
      ctx.font = bungeeFont(fsBox);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, boxHead, W / 2, by0 + bh / 2 + 12, 0.86);
    }

    // 4. Hàng giá cỡ đại phía dưới
    const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
    const priceClean = toUpperVi(gsState.priceText);
    if (!priceClean) return;

    const baselineY = 1285;
    const splitMatch = (v.priceStyle === 'sale_split') ? priceClean.match(/^(.+?)(\.000[ĐD])$/) : null;

    if (splitMatch) {
      // MẪU 9: GIÁ SỐC NGÀY SALE SẬP SÀN — số chính "0.000" cực đại + đuôi ".000Đ" nhỏ căn đáy
      const mainPart = splitMatch[1];
      const suffixPart = splitMatch[2];
      const mainScaleX = 0.76;
      const sufScaleX = 0.84;
      const sufFs = Math.round(126 * Math.min(1.12, Math.max(0.85, userScale)));

      ctx.font = bungeeFont(sufFs);
      const wSuf = measureTextWidthSafe(ctx, suffixPart, sufFs) * sufScaleX;
      const gap = 16;
      const maxMainW = Math.min(1860, Math.round(1840 * Math.min(1.02, userScale))) - wSuf - gap;
      const mainFs = fitScaledFontSize(ctx, mainPart, bungeeFont, maxMainW, Math.min(560, Math.round(520 * userScale)), 130, mainScaleX);

      ctx.font = bungeeFont(mainFs);
      const wMain = measureTextWidthSafe(ctx, mainPart, mainFs) * mainScaleX;
      const totalW = wMain + gap + wSuf;
      const startX = (W - totalW) / 2;

      ctx.fillStyle = INK;
      ctx.save();
      ctx.translate(startX, baselineY);
      ctx.scale(mainScaleX, 1);
      ctx.font = bungeeFont(mainFs);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(mainPart, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.translate(startX + wMain + gap, baselineY);
      ctx.scale(sufScaleX, 1);
      ctx.font = bungeeFont(sufFs);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(suffixPart, 0, 0);
      ctx.restore();
    } else {
      // MẪU 8: ĐỒNG GIÁ ("00.000Đ") — cỡ đại đồng đều trải rộng khung ngang
      const mainScaleX = 0.76;
      const maxW = Math.min(1860, Math.round(1840 * Math.min(1.02, userScale)));
      const fsPrice = fitScaledFontSize(ctx, priceClean, bungeeFont, maxW, Math.min(520, Math.round(480 * userScale)), 120, mainScaleX);
      ctx.font = bungeeFont(fsPrice);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, priceClean, W / 2, 1052, mainScaleX);
    }
  }

  // --------------------------------------------------------------------------
  // 3D. RENDERER NHÓM STICKER TRÒN (HOÀN TIỀN / TRẢ CHẬM / ĐẶC QUYỀN — 2000×2000)
  // --------------------------------------------------------------------------

  function drawCircleStar(ctx, cx, cy, rOut, rIn, rotDeg) {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const ang = ((-90 + (rotDeg || 0) + k * 36) * Math.PI) / 180;
      const r = k % 2 === 0 ? rOut : rIn;
      const x = cx + r * Math.cos(ang);
      const y = cy + r * Math.sin(ang);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawCircleRingStroke(ctx, cx, cy, radius, lineWidth, color) {
    if (typeof ctx.arc !== 'function') return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.restore();
  }

  function drawAnnulusClippedRect(ctx, cx, cy, rOuter, rInner, rx, ry, rw, rh, color) {
    if (typeof ctx.arc !== 'function' || typeof ctx.clip !== 'function') return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter, 0, Math.PI * 2, false);
    ctx.arc(cx, cy, rInner, 0, Math.PI * 2, true);
    ctx.clip('evenodd');
    ctx.fillStyle = color;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
  }

  function drawCircleStickerCanvas(canvas, emblemImg, v) {
    const S = GS_CANVAS_SIZE;
    const cx = S / 2;
    const cy = S / 2;
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, S, S);

    const INK = '#000000';
    const bungeeFont = (fs) => `400 ${fs}px "Bungee", "UTM Impact", "Montserrat", sans-serif`;
    const avoRegFont = (fs) => `400 ${fs}px "UTM Avo", "Plus Jakarta Sans", sans-serif`;
    const avoBoldFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
    const style = v.circleStyle;

    // 1. Vẽ khung viền tròn chuẩn 100% ảnh mẫu (nền trong suốt 100% — chỉ mực đen)
    if (style === 'hoantien') {
      // Vòng ngoài đậm (936..980) + vòng trong (744..768) + 2 dải đen bên hông cắt ngang + 5 sao trên & 5 sao dưới
      drawCircleRingStroke(ctx, cx, cy, 958, 44, INK);
      drawCircleRingStroke(ctx, cx, cy, 756, 24, INK);
      drawAnnulusClippedRect(ctx, cx, cy, 940, 766, 0, cy - 465, S, 930, INK);

      ctx.fillStyle = INK;
      const rArc = 852;
      [-2, -1, 0, 1, 2].forEach(k => {
        const radTop = ((-90 + k * 10.2) * Math.PI) / 180;
        drawCircleStar(ctx, cx + rArc * Math.cos(radTop), cy + rArc * Math.sin(radTop), 48, 20, k * 10.2);
        const radBot = ((90 - k * 10.2) * Math.PI) / 180;
        drawCircleStar(ctx, cx + rArc * Math.cos(radBot), cy + rArc * Math.sin(radBot), 48, 20, -k * 10.2);
      });
    } else if (style === 'tracham') {
      // Vòng đôi (ngoài mảnh 962..980 + trong đậm 864..896) + dải đen đặc đỉnh trên
      drawCircleRingStroke(ctx, cx, cy, 971, 18, INK);
      drawCircleRingStroke(ctx, cx, cy, 880, 32, INK);
      drawAnnulusClippedRect(ctx, cx, cy, 976, 878, cx - 675, 0, 1350, cy, INK);
    } else {
      // ĐẶC QUYỀN: nửa trên vòng đôi + nửa dưới dải đen đặc dày (864..980)
      drawCircleRingStroke(ctx, cx, cy, 971, 18, INK);
      drawCircleRingStroke(ctx, cx, cy, 880, 32, INK);
      drawAnnulusClippedRect(ctx, cx, cy, 980, 864, 0, cy, S, cy, INK);
    }

    // 2. Biểu tượng logo hình tròn đen (nhân vật chạy trong suốt ở giữa)
    if (gsState.showBrandBar && emblemImg) {
      const emSz = 256;
      const emCy = style === 'hoantien' ? 426 : 336;
      ctx.drawImage(emblemImg, Math.round(cx - emSz / 2), Math.round(emCy - emSz / 2), emSz, emSz);
    }

    // 3. Nội dung chữ theo từng mẫu tròn (mặc định IN HOA chuẩn tiếng Việt)
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;

    if (style === 'hoantien') {
      const line1 = toUpperVi(gsState.circleLine1);
      const line2 = toUpperVi(gsState.circleLine2);
      const subLines = String(gsState.circleSub || '')
        .split(/\r?\n/)
        .map(s => toUpperVi(s))
        .filter(Boolean)
        .slice(0, 2);

      if (line1) {
        const fs1 = fitScaledFontSize(ctx, line1, bungeeFont, 960, 265, 76, 0.84);
        ctx.font = bungeeFont(fs1);
        drawOpticallyCenteredText(ctx, line1, cx, 745, 0.84);
      }
      if (line2) {
        const fs2 = fitScaledFontSize(ctx, line2, bungeeFont, 1220, 390, 96, 0.82);
        ctx.font = bungeeFont(fs2);
        drawOpticallyCenteredText(ctx, line2, cx, 1068, 0.82);
      }
      if (subLines.length === 1) {
        const fsS = fitScaledFontSize(ctx, subLines[0], bungeeFont, 1140, 144, 46, 0.80);
        ctx.font = bungeeFont(fsS);
        drawOpticallyCenteredText(ctx, subLines[0], cx, 1435, 0.80);
      } else if (subLines.length >= 2) {
        const fsA = fitScaledFontSize(ctx, subLines[0], bungeeFont, 1140, 134, 42, 0.80);
        const fsB = fitScaledFontSize(ctx, subLines[1], bungeeFont, 940, 134, 42, 0.80);
        const fsS = Math.min(fsA, fsB);
        ctx.font = bungeeFont(fsS);
        drawOpticallyCenteredText(ctx, subLines[0], cx, 1372, 0.80);
        drawOpticallyCenteredText(ctx, subLines[1], cx, 1515, 0.80);
      }
    } else if (style === 'tracham') {
      const headClean = toUpperVi(gsState.heading);
      if (headClean) {
        const fsH = fitScaledFontSize(ctx, headClean, bungeeFont, 1320, 200, 60, 0.82);
        ctx.font = bungeeFont(fsH);
        drawOpticallyCenteredText(ctx, headClean, cx, 594, 0.82);
      }

      const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
      const priceClean = toUpperVi(gsState.priceText);
      const promoLines = String(gsState.promoLabel || '')
        .split(/\r?\n/)
        .map(s => toUpperVi(s))
        .filter(Boolean)
        .slice(0, 2);

      if (priceClean) {
        const hasPct = priceClean.length > 1 && priceClean.endsWith('%');
        const mainNum = hasPct ? priceClean.slice(0, -1) : priceClean;
        const baselineY = 1448;

        const lblScaleX = 0.80;
        let lblFs = Math.round(166 * Math.min(1.06, Math.max(0.85, userScale)));
        let lblW = 0;
        if (promoLines.length > 0) {
          promoLines.forEach(line => {
            lblFs = Math.min(lblFs, fitScaledFontSize(ctx, line, bungeeFont, 410, lblFs, 48, lblScaleX));
          });
          ctx.font = bungeeFont(lblFs);
          promoLines.forEach(line => {
            lblW = Math.max(lblW, measureTextWidthSafe(ctx, line, lblFs) * lblScaleX);
          });
        }

        const gapLbl = lblW > 0 ? 24 : 0;
        const availW = 1520 - lblW - gapLbl;
        const numScaleX = mainNum.length <= 1 ? 0.80 : (mainNum.length === 2 ? 0.72 : 0.64);
        const pctScaleX = 0.84;
        const pctRatio = 0.45;
        let numFs = Math.min(980, Math.round((mainNum.length <= 1 ? 920 : 760) * userScale));

        while (numFs > 200) {
          ctx.font = bungeeFont(numFs);
          const wNum = measureTextWidthSafe(ctx, mainNum, numFs) * numScaleX;
          let wPctEff = 0;
          if (hasPct) {
            const pFs = Math.round(numFs * pctRatio);
            ctx.font = bungeeFont(pFs);
            wPctEff = measureTextWidthSafe(ctx, '%', pFs) * pctScaleX * 0.72;
          }
          if (wNum + wPctEff <= availW) break;
          numFs = Math.max(200, Math.floor(numFs * Math.min(0.95, availW / (wNum + wPctEff))));
        }

        ctx.font = bungeeFont(numFs);
        const wNum = measureTextWidthSafe(ctx, mainNum, numFs) * numScaleX;
        const pctFs = Math.round(numFs * pctRatio);
        let wPct = 0;
        let overlapPx = 0;
        if (hasPct) {
          ctx.font = bungeeFont(pctFs);
          wPct = measureTextWidthSafe(ctx, '%', pctFs) * pctScaleX;
          overlapPx = Math.round(wPct * 0.28);
        }

        const totalW = lblW + gapLbl + wNum + (hasPct ? (wPct - overlapPx) : 0);
        const startX = (S - totalW) / 2;

        if (promoLines.length > 0) {
          const lblRightX = startX + lblW;
          const lblBottomY = baselineY - 115;
          const stepY = Math.round(lblFs * 0.96);
          ctx.fillStyle = INK;
          ctx.font = bungeeFont(lblFs);
          promoLines.forEach((line, idx) => {
            const fromBottom = promoLines.length - 1 - idx;
            ctx.save();
            ctx.translate(lblRightX, lblBottomY - fromBottom * stepY);
            ctx.scale(lblScaleX, 1);
            ctx.textAlign = 'right';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(line, 0, 0);
            ctx.restore();
          });
        }

        const numX = startX + lblW + gapLbl;
        ctx.save();
        ctx.translate(numX, baselineY);
        ctx.scale(numScaleX, 1);
        ctx.font = bungeeFont(numFs);
        ctx.fillStyle = INK;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(mainNum, 0, 0);
        ctx.restore();

        if (hasPct) {
          const pctX = numX + wNum - overlapPx;
          ctx.save();
          ctx.translate(pctX, baselineY);
          ctx.scale(pctScaleX, 1);
          ctx.font = bungeeFont(pctFs);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.lineWidth = Math.max(38, Math.round(pctFs * 0.15));
          ctx.globalCompositeOperation = 'destination-out';
          ctx.strokeStyle = INK;
          ctx.strokeText('%', 0, 0);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = INK;
          ctx.fillText('%', 0, 0);
          ctx.restore();
        }
      }

      const f1 = toUpperVi(gsState.circleFoot1);
      const f2 = toUpperVi(gsState.circleFoot2);
      if (f1) {
        const fsF1 = fitScaledFontSize(ctx, f1, avoRegFont, 1080, 62, 28, 0.95);
        ctx.font = avoRegFont(fsF1);
        ctx.fillStyle = INK;
        drawOpticallyCenteredText(ctx, f1, cx, 1605, 0.95);
      }
      if (f2) {
        const fsF2 = fitScaledFontSize(ctx, f2, avoBoldFont, 1080, 68, 28, 0.95);
        ctx.font = avoBoldFont(fsF2);
        ctx.fillStyle = INK;
        drawOpticallyCenteredText(ctx, f2, cx, 1692, 0.95);
      }
    } else {
      // ĐẶC QUYỀN: SẢN PHẨM / ĐẶC / QUYỀN + CHỈ CÓ TẠI / ĐIỆN MÁY XANH
      const l1 = toUpperVi(gsState.circleLine1);
      const l2 = toUpperVi(gsState.circleLine2);
      const l3 = toUpperVi(gsState.circleLine3);
      if (l1) {
        const fs1 = fitScaledFontSize(ctx, l1, bungeeFont, 1340, 206, 60, 0.82);
        ctx.font = bungeeFont(fs1);
        drawOpticallyCenteredText(ctx, l1, cx, 610, 0.82);
      }
      if (l2) {
        const fs2 = fitScaledFontSize(ctx, l2, bungeeFont, 1280, 355, 86, 0.84);
        ctx.font = bungeeFont(fs2);
        drawOpticallyCenteredText(ctx, l2, cx, 932, 0.84);
      }
      if (l3) {
        const fs3 = fitScaledFontSize(ctx, l3, bungeeFont, 1480, 355, 86, 0.82);
        ctx.font = bungeeFont(fs3);
        drawOpticallyCenteredText(ctx, l3, cx, 1296, 0.82);
      }

      const f1 = toUpperVi(gsState.circleFoot1);
      const f2 = toUpperVi(gsState.circleFoot2);
      if (f1) {
        const fsF1 = fitScaledFontSize(ctx, f1, avoRegFont, 980, 62, 28, 0.95);
        ctx.font = avoRegFont(fsF1);
        ctx.fillStyle = INK;
        drawOpticallyCenteredText(ctx, f1, cx, 1605, 0.95);
      }
      if (f2) {
        const fsF2 = fitScaledFontSize(ctx, f2, avoBoldFont, 1080, 68, 28, 0.95);
        ctx.font = avoBoldFont(fsF2);
        ctx.fillStyle = INK;
        drawOpticallyCenteredText(ctx, f2, cx, 1692, 0.95);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3E. RENDERER MẪU LAPTOP POPUP A4 HSSV (2 NGĂN CHIA NGANG — 2000×1414)
  // --------------------------------------------------------------------------

  function drawLaptopHssvCanvas(canvas) {
    const W = GS_RECT_LANDSCAPE_W;
    const H = GS_RECT_LANDSCAPE_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const oswaldFont = (fs) => `700 ${fs}px "Oswald", "UTM Impact", sans-serif`;
    const avoBoldFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;

    // 1. Viền khung chữ nhật đen mảnh sắc nét sát mép + đường chia ngang tỷ lệ chuẩn 53.9%
    const borderW = 5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = borderW;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(borderW / 2, borderW / 2, W - borderW, H - borderW);
    }
    const divY = Math.round(H * 0.539);
    ctx.fillStyle = INK;
    ctx.fillRect(0, divY - 2, W, 4);

    const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;

    // 2. Ngăn trên (0 .. divY): Tiêu đề (mặc định "TOÀN BỘ LAPTOP" / "GIẢM THÊM ĐẾN") + mức giảm lớn ("300 K")
    const topLines = String(gsState.laptopTopTitle || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);

    if (topLines.length >= 2) {
      const fsA = fitScaledFontSize(ctx, topLines[0], oswaldFont, 1680, 92, 40, 0.90);
      const fsB = fitScaledFontSize(ctx, topLines[1], oswaldFont, 1680, 92, 40, 0.90);
      const fsTop = Math.min(fsA, fsB);
      ctx.font = oswaldFont(fsTop);
      drawOpticallyCenteredText(ctx, topLines[0], W / 2, 134, 0.90);
      drawOpticallyCenteredText(ctx, topLines[1], W / 2, 276, 0.90);
    } else if (topLines.length === 1) {
      const fsTop = fitScaledFontSize(ctx, topLines[0], oswaldFont, 1680, 104, 42, 0.90);
      ctx.font = oswaldFont(fsTop);
      drawOpticallyCenteredText(ctx, topLines[0], W / 2, 200, 0.90);
    }

    const topPriceClean = toUpperVi(gsState.laptopTopPrice);
    if (topPriceClean) {
      const trackPx = topPriceClean.length <= 6 ? 22 : 12;
      const maxW1 = Math.min(1820, Math.round(1760 * Math.min(1.03, userScale)));
      const maxFs1 = Math.min(340, Math.round(295 * userScale));
      const fs1 = fitSingleLineFontSize(ctx, topPriceClean, avoBoldFont, maxW1, maxFs1, 92, trackPx);
      ctx.font = avoBoldFont(fs1);
      drawTrackedText(ctx, topPriceClean, W / 2, 542, trackPx, Math.max(3, Math.round(fs1 * 0.022)));
    }

    // 3. Ngăn dưới (divY .. H): Tiêu đề (mặc định "HS-SV GIẢM THÊM ĐẾN") + mức giảm cực đại ("1.000.000Đ")
    const botLines = String(gsState.laptopBotTitle || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);

    if (botLines.length >= 2) {
      const fsA = fitScaledFontSize(ctx, botLines[0], oswaldFont, 1680, 82, 36, 0.90);
      const fsB = fitScaledFontSize(ctx, botLines[1], oswaldFont, 1680, 82, 36, 0.90);
      const fsBot = Math.min(fsA, fsB);
      ctx.font = oswaldFont(fsBot);
      drawOpticallyCenteredText(ctx, botLines[0], W / 2, divY + 94, 0.90);
      drawOpticallyCenteredText(ctx, botLines[1], W / 2, divY + 196, 0.90);
    } else if (botLines.length === 1) {
      const fsBot = fitScaledFontSize(ctx, botLines[0], oswaldFont, 1680, 92, 40, 0.90);
      ctx.font = oswaldFont(fsBot);
      drawOpticallyCenteredText(ctx, botLines[0], W / 2, divY + 128, 0.90);
    }

    const botPriceClean = toUpperVi(gsState.priceText);
    if (botPriceClean) {
      const trackPx = botPriceClean.length <= 6 ? 22 : (botPriceClean.length <= 10 ? 14 : 8);
      const maxW2 = Math.min(1860, Math.round(1840 * Math.min(1.02, userScale)));
      const maxFs2 = Math.min(340, Math.round(295 * userScale));
      const fs2 = fitSingleLineFontSize(ctx, botPriceClean, avoBoldFont, maxW2, maxFs2, 92, trackPx);
      ctx.font = avoBoldFont(fs2);
      const priceY2 = botLines.length >= 2 ? (divY + 432) : (divY + 392);
      drawTrackedText(ctx, botPriceClean, W / 2, priceY2, trackPx, Math.max(3, Math.round(fs2 * 0.022)));
    }
  }

  // --------------------------------------------------------------------------
  // 3F. RENDERER MẪU LAPTOP 4 Ô KHUYẾN MÃI CHÍNH (2000×1414 — NỀN TRONG SUỐT)
  // --------------------------------------------------------------------------

  function tracePolygonPts(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    });
    ctx.closePath();
  }

  function makeChamferRectPts(x0, y0, x1, y1, c) {
    return [
      [x0 + c, y0], [x1 - c, y0],
      [x1, y0 + c], [x1, y1 - c],
      [x1 - c, y1], [x0 + c, y1],
      [x0, y1 - c], [x0, y0 + c]
    ];
  }

  function drawOpticallyLeftText(ctx, text, x, cy, scaleX, strokeW) {
    if (!text) return;
    const sx = scaleX || 1;
    ctx.save();
    ctx.translate(x, cy);
    if (Math.abs(sx - 1) > 0.004) ctx.scale(sx, 1);
    ctx.textAlign = 'left';
    const m = ctx.measureText(text);
    let drawY = 0;
    if (
      m &&
      typeof m.actualBoundingBoxAscent === 'number' &&
      typeof m.actualBoundingBoxDescent === 'number' &&
      (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) > 0
    ) {
      ctx.textBaseline = 'alphabetic';
      drawY = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    } else {
      ctx.textBaseline = 'middle';
    }
    if (strokeW > 0) {
      ctx.lineWidth = strokeW;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, 0, drawY);
    }
    ctx.fillText(text, 0, drawY);
    ctx.restore();
  }

  function drawKmIconOffice(ctx, cx, cy, sz) {
    const s = sz / 100;
    const x0 = cx - 50 * s;
    const y0 = cy - 50 * s;
    const pts = [
      [x0 + 16 * s, y0 + 22 * s],
      [x0 + 62 * s, y0 + 4 * s],
      [x0 + 88 * s, y0 + 12 * s],
      [x0 + 88 * s, y0 + 88 * s],
      [x0 + 62 * s, y0 + 96 * s],
      [x0 + 16 * s, y0 + 80 * s],
      [x0 + 62 * s, y0 + 85 * s],
      [x0 + 62 * s, y0 + 23 * s],
      [x0 + 34 * s, y0 + 31 * s],
      [x0 + 34 * s, y0 + 73 * s]
    ];
    ctx.save();
    ctx.fillStyle = '#000000';
    tracePolygonPts(ctx, pts);
    ctx.fill();
    ctx.restore();
  }

  function drawKmIconZeroPct(ctx, cx, cy, sz) {
    const bungee = (fs) => `400 ${fs}px "Bungee", "UTM Impact", sans-serif`;
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.font = bungee(Math.round(sz * 0.90));
    drawOpticallyCenteredText(ctx, '0', cx - sz * 0.16, cy - sz * 0.02, 0.76);
    ctx.font = bungee(Math.round(sz * 0.42));
    drawOpticallyCenteredText(ctx, '%', cx + sz * 0.27, cy - sz * 0.16, 0.86);

    const cw = sz * 0.40;
    const ch = sz * 0.27;
    const rx0 = cx + sz * 0.07;
    const ry0 = cy + sz * 0.14;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(rx0 - 6, ry0 - 6, cw + 12, ch + 12);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000000';
    ctx.fillRect(rx0, ry0, cw, ch);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(rx0 + 4, ry0 + ch * 0.22, cw - 8, ch * 0.18);
    ctx.fillRect(rx0 + cw * 0.14, ry0 + ch * 0.56, cw * 0.26, ch * 0.22);
    ctx.restore();
  }

  function drawKmIconGradCap(ctx, cx, cy, sz) {
    const s = sz / 100;
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    // Mũ vuông chóp trên
    tracePolygonPts(ctx, [
      [cx, cy - 36 * s],
      [cx + 48 * s, cy - 12 * s],
      [cx, cy + 12 * s],
      [cx - 48 * s, cy - 12 * s]
    ]);
    ctx.fill();
    // Thân mũ bên dưới
    tracePolygonPts(ctx, [
      [cx - 28 * s, cy + 4 * s],
      [cx, cy + 18 * s],
      [cx + 28 * s, cy + 4 * s],
      [cx + 28 * s, cy + 28 * s],
      [cx, cy + 40 * s],
      [cx - 28 * s, cy + 28 * s]
    ]);
    ctx.fill();
    // Khe tách trong suốt giữa chóp & thân mũ
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = Math.max(4, Math.round(5.5 * s));
    ctx.beginPath();
    ctx.moveTo(cx - 32 * s, cy + 1 * s);
    ctx.lineTo(cx, cy + 16 * s);
    ctx.lineTo(cx + 32 * s, cy + 1 * s);
    ctx.stroke();
    // Dây tua rua bên phải
    ctx.globalCompositeOperation = 'source-over';
    const tx = cx + 42 * s;
    ctx.lineWidth = Math.max(4, Math.round(4.5 * s));
    ctx.beginPath();
    ctx.moveTo(tx, cy - 10 * s);
    ctx.lineTo(tx, cy + 22 * s);
    ctx.stroke();
    if (typeof ctx.arc === 'function') {
      ctx.beginPath();
      ctx.arc(tx, cy + 25 * s, 6 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawKmIconSwap(ctx, cx, cy, sz) {
    const rOut = sz * 0.44;
    const rIn = sz * 0.25;
    const rMid = (rOut + rIn) / 2;
    const thick = rOut - rIn;
    const specs = [
      [195, 322, 354],
      [15, 142, 174]
    ];
    ctx.save();
    ctx.fillStyle = '#000000';
    specs.forEach(([sDeg, eDeg, tDeg]) => {
      const pts = [];
      const steps = 28;
      for (let k = 0; k <= steps; k++) {
        const a = ((sDeg + ((eDeg - sDeg) * k) / steps) * Math.PI) / 180;
        pts.push([cx + rOut * Math.cos(a), cy + rOut * Math.sin(a)]);
      }
      for (let k = steps; k >= 0; k--) {
        const a = ((sDeg + ((eDeg - sDeg) * k) / steps) * Math.PI) / 180;
        pts.push([cx + rIn * Math.cos(a), cy + rIn * Math.sin(a)]);
      }
      tracePolygonPts(ctx, pts);
      ctx.fill();

      const aBase = ((eDeg - 4) * Math.PI) / 180;
      const aTip = (tDeg * Math.PI) / 180;
      const rHi = rOut + thick * 0.84;
      const rLo = Math.max(2, rIn - thick * 0.78);
      tracePolygonPts(ctx, [
        [cx + rHi * Math.cos(aBase), cy + rHi * Math.sin(aBase)],
        [cx + rMid * Math.cos(aTip), cy + rMid * Math.sin(aTip)],
        [cx + rLo * Math.cos(aBase), cy + rLo * Math.sin(aBase)]
      ]);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawLaptopKm4Canvas(canvas) {
    const W = GS_RECT_LANDSCAPE_W;
    const H = GS_RECT_LANDSCAPE_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const bungeeFont = (fs) => `400 ${fs}px "Bungee", "UTM Impact", sans-serif`;
    const avoBoldFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;

    // 1. Khung viền đôi vát 4 góc công nghệ trên nền trong suốt 100%
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    tracePolygonPts(ctx, makeChamferRectPts(18, 128, W - 18, H - 18, 76));
    if (typeof ctx.stroke === 'function') ctx.stroke();

    ctx.lineWidth = 6;
    tracePolygonPts(ctx, makeChamferRectPts(40, 150, W - 40, H - 40, 64));
    if (typeof ctx.stroke === 'function') ctx.stroke();

    // 2. Dải tiêu đề LỚN phía trên (khung lục giác đen + viền rỗng + ‹ TIÊU ĐỀ BỰ ›)
    const banX0 = 150;
    const banX1 = W - 150;
    const banY0 = 16;
    const banY1 = 264;
    const cut = 76;
    const banMidY = Math.round((banY0 + banY1) / 2);
    const banOuter = [
      [banX0 + cut, banY0], [banX1 - cut, banY0],
      [banX1, banMidY],
      [banX1 - cut, banY1], [banX0 + cut, banY1],
      [banX0, banMidY]
    ];
    ctx.save();
    ctx.fillStyle = INK;
    tracePolygonPts(ctx, banOuter);
    ctx.fill();

    // Viền mảnh trong suốt + dấu ‹ › + chữ tiêu đề BỰ cắt xuyên trong suốt (destination-out)
    ctx.globalCompositeOperation = 'destination-out';
    const padB = 14;
    const banInner = [
      [banX0 + cut + 8, banY0 + padB], [banX1 - cut - 8, banY0 + padB],
      [banX1 - padB - 6, banMidY],
      [banX1 - cut - 8, banY1 - padB], [banX0 + cut + 8, banY1 - padB],
      [banX0 + padB + 6, banMidY]
    ];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    tracePolygonPts(ctx, banInner);
    if (typeof ctx.stroke === 'function') ctx.stroke();

    // Dấu ‹ bên trái và › bên phải
    const chevW = 42;
    const chevH = 56;
    const lx = banX0 + cut + 44;
    const rx = banX1 - cut - 44;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lx + chevW, banMidY - chevH);
    ctx.lineTo(lx, banMidY);
    ctx.lineTo(lx + chevW, banMidY + chevH);
    if (typeof ctx.stroke === 'function') ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - chevW, banMidY - chevH);
    ctx.lineTo(rx, banMidY);
    ctx.lineTo(rx - chevW, banMidY + chevH);
    if (typeof ctx.stroke === 'function') ctx.stroke();

    const headClean = toUpperVi(gsState.heading || 'KHUYẾN MÃI CHÍNH');
    if (headClean) {
      const maxHeadW = (banX1 - banX0) - 2 * cut - 210;
      const fsHead = fitScaledFontSize(ctx, headClean, bungeeFont, maxHeadW, 146, 56, 0.88);
      ctx.font = bungeeFont(fsHead);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, headClean, W / 2, banMidY - 2, 0.88);
    }
    ctx.restore();

    // 3. Lưới 2×2 gồm 4 ô khuyến mãi vát góc (tuỳ chỉnh độc lập từng ô)
    const gx0 = 76;
    const gy0 = 304;
    const gapX = 32;
    const gapY = 32;
    const boxW = Math.floor((W - gx0 * 2 - gapX) / 2);
    const boxH = Math.floor((H - 76 - gy0 - gapY) / 2);
    const showIcons = !!gsState.showBrandBar;

    const cells = [
      { icon: 'office', text: gsState.kmBox1 },
      { icon: 'zero', text: gsState.kmBox2 },
      { icon: 'grad', text: gsState.kmBox3 },
      { icon: 'swap', text: gsState.kmBox4 }
    ];

    cells.forEach((cell, idx) => {
      const r = Math.floor(idx / 2);
      const c = idx % 2;
      const x0 = gx0 + c * (boxW + gapX);
      const y0 = gy0 + r * (boxH + gapY);
      const x1 = x0 + boxW;
      const y1 = y0 + boxH;
      const cyBox = Math.round((y0 + y1) / 2);

      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      tracePolygonPts(ctx, makeChamferRectPts(x0, y0, x1, y1, 42));
      if (typeof ctx.stroke === 'function') ctx.stroke();

      let tx = x0 + 54;
      let maxTw = boxW - 108;

      if (showIcons) {
        const iconCx = x0 + 158;
        const iconSz = 228;
        if (cell.icon === 'office') drawKmIconOffice(ctx, iconCx, cyBox, iconSz);
        else if (cell.icon === 'zero') drawKmIconZeroPct(ctx, iconCx, cyBox, iconSz);
        else if (cell.icon === 'grad') drawKmIconGradCap(ctx, iconCx, cyBox, iconSz);
        else drawKmIconSwap(ctx, iconCx, cyBox, iconSz);

        const divX = x0 + 304;
        ctx.fillStyle = INK;
        ctx.fillRect(divX - 3, y0 + 68, 7, boxH - 136);
        tx = divX + 36;
        maxTw = x1 - tx - 34;
      }

      const lines = String(cell.text || '')
        .split(/\r?\n/)
        .map(s => toUpperVi(s))
        .filter(Boolean)
        .slice(0, 3);

      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      if (lines.length === 1) {
        const fs = fitScaledFontSize(ctx, lines[0], avoBoldFont, maxTw, 118, 42, 0.94);
        ctx.font = avoBoldFont(fs);
        if (showIcons) drawOpticallyLeftText(ctx, lines[0], tx, cyBox, 0.94, Math.max(2, Math.round(fs * 0.022)));
        else drawOpticallyCenteredText(ctx, lines[0], Math.round((x0 + x1) / 2), cyBox, 0.94);
      } else if (lines.length === 2) {
        const fs1 = fitScaledFontSize(ctx, lines[0], avoBoldFont, maxTw, 96, 40, 0.94);
        const fs2 = fitScaledFontSize(ctx, lines[1], avoBoldFont, maxTw, 78, 34, 0.94);
        ctx.font = avoBoldFont(fs1);
        if (showIcons) drawOpticallyLeftText(ctx, lines[0], tx, cyBox - 58, 0.94, Math.max(2, Math.round(fs1 * 0.022)));
        else drawOpticallyCenteredText(ctx, lines[0], Math.round((x0 + x1) / 2), cyBox - 58, 0.94);
        ctx.font = avoBoldFont(fs2);
        if (showIcons) drawOpticallyLeftText(ctx, lines[1], tx, cyBox + 56, 0.94, Math.max(1, Math.round(fs2 * 0.014)));
        else drawOpticallyCenteredText(ctx, lines[1], Math.round((x0 + x1) / 2), cyBox + 56, 0.94);
      } else if (lines.length >= 3) {
        const big1 = lines[0].length <= 5 ? 132 : 90;
        const big3 = lines[2].length <= 8 ? 122 : 96;
        const fs1 = fitScaledFontSize(ctx, lines[0], avoBoldFont, maxTw, big1, 40, 0.95);
        const fs2 = fitScaledFontSize(ctx, lines[1], avoBoldFont, maxTw, 64, 32, 0.95);
        const fs3 = fitScaledFontSize(ctx, lines[2], avoBoldFont, maxTw, big3, 40, 0.94);
        const midX = Math.round((x0 + x1) / 2);

        ctx.font = avoBoldFont(fs1);
        if (showIcons) drawOpticallyLeftText(ctx, lines[0], tx, cyBox - 122, 0.95, Math.max(2, Math.round(fs1 * 0.024)));
        else drawOpticallyCenteredText(ctx, lines[0], midX, cyBox - 122, 0.95);

        ctx.font = avoBoldFont(fs2);
        if (showIcons) drawOpticallyLeftText(ctx, lines[1], tx, cyBox + 2, 0.95, Math.max(1, Math.round(fs2 * 0.01)));
        else drawOpticallyCenteredText(ctx, lines[1], midX, cyBox + 2, 0.95);

        ctx.font = avoBoldFont(fs3);
        if (showIcons) drawOpticallyLeftText(ctx, lines[2], tx, cyBox + 122, 0.94, Math.max(2, Math.round(fs3 * 0.024)));
        else drawOpticallyCenteredText(ctx, lines[2], midX, cyBox + 122, 0.94);
      }
    });
  }

  // --------------------------------------------------------------------------
  // 3G. RENDERER MẪU BẢNG TÊN NHÂN VIÊN — MẪU MỚI NHỎ (1480×440 = 7.4×2.2 CM)
  // --------------------------------------------------------------------------

  function drawBangTenCanvas(canvas, runningManImg) {
    const W = GS_BADGE_W;
    const H = GS_BADGE_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const avoBoldFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
    const avoRegFont = (fs) => `400 ${fs}px "UTM Avo", "Plus Jakarta Sans", sans-serif`;
    const showLogo = !!gsState.showBrandBar;
    const blkW = showLogo ? 464 : 0;

    // 1. Viền khung mảnh sắc nét bao ngoài toàn bảng tên (trên nền trong suốt 100%)
    ctx.strokeStyle = '#555555';
    ctx.lineWidth = 5;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(2.5, 2.5, W - 5, H - 5);
    }

    // 2. Khối đen bên trái + lỗ tròn trong suốt + biểu tượng người chạy TGDD/ĐMX
    if (showLogo) {
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, blkW, H);

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = INK;
      if (typeof ctx.arc === 'function') {
        ctx.beginPath();
        ctx.arc(blkW / 2, H / 2, 174, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (runningManImg) {
        const rmSz = 350;
        ctx.drawImage(
          runningManImg,
          Math.round(blkW / 2 - rmSz / 2),
          Math.round(H / 2 - rmSz / 2),
          rmSz,
          rmSz
        );
      }
    }

    // 3. Khung thông tin bên phải: TÊN (đậm) + đường kẻ ngăn + BỘ PHẬN (mảnh) — mặc định IN HOA
    const rx = Math.round((blkW + W) / 2);
    const maxTw = showLogo ? 900 : 1320;
    const nameClean = toUpperVi(gsState.badgeName);
    const deptClean = toUpperVi(gsState.badgeDept);

    if (nameClean) {
      const fsName = fitScaledFontSize(ctx, nameClean, avoBoldFont, maxTw, 96, 40, 1);
      ctx.font = avoBoldFont(fsName);
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      drawTrackedText(ctx, nameClean, rx, 128, 0, 1.5);
    }

    const divW = showLogo ? 466 : 660;
    ctx.fillStyle = '#666666';
    ctx.fillRect(Math.round(rx - divW / 2), 214, divW, 4);

    if (deptClean) {
      const fsDept = fitScaledFontSize(ctx, deptClean, avoRegFont, maxTw, 70, 32, 1);
      ctx.font = avoRegFont(fsDept);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, deptClean, rx, 316, 1);
    }
  }

  // --------------------------------------------------------------------------
  // 3H. RENDERER MẪU ĐIỆN THOẠI (7×10 CM = 1400×2000 — NỀN TRONG SUỐT)
  // --------------------------------------------------------------------------

  function drawCard7x10Canvas(canvas) {
    const W = GS_CARD7X10_W;
    const H = GS_CARD7X10_H;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const INK = '#000000';
    const avoBoldFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
    const bungeeFont = (fs) => `400 ${fs}px "Bungee", "UTM Impact", "Montserrat", sans-serif`;
    const oswaldMedFont = (fs) => `500 ${fs}px "Oswald", sans-serif`;
    const oswaldBoldFont = (fs) => `700 ${fs}px "Oswald", sans-serif`;

    // 1. Viền khung chữ nhật đen sắc nét sát mép ngoài (cắt viền nét đứt cách đúng 2mm)
    const borderW = 9;
    ctx.strokeStyle = INK;
    ctx.lineWidth = borderW;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(borderW / 2, borderW / 2, W - borderW, H - borderW);
    }

    // 2. Thanh ngành hàng nền đen trên cùng (đục chữ trong suốt destination-out chuẩn in nền trong suốt)
    const catClean = toUpperVi(gsState.categoryName);
    const barX = 50;
    const barY = 46;
    const barW = W - barX * 2;
    const barH = 140;
    ctx.fillStyle = INK;
    ctx.fillRect(barX, barY, barW, barH);
    if (catClean) {
      const fsCat = fitScaledFontSize(ctx, catClean, avoBoldFont, barW - 90, 84, 34, 1.02);
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.font = avoBoldFont(fsCat);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, catClean, W / 2, barY + barH / 2, 1.02);
      ctx.restore();
    }

    // 3. Tiêu đề nổi bật ("GIÁ SỐC") — font Bungee chuẩn ảnh mẫu
    ctx.fillStyle = INK;
    const headClean = toUpperVi(gsState.heading);
    if (headClean) {
      const fsHead = fitScaledFontSize(ctx, headClean, bungeeFont, 1220, 240, 72, 0.88);
      ctx.font = bungeeFont(fsHead);
      drawOpticallyCenteredText(ctx, headClean, W / 2, 412, 0.88);
    }

    // 4. Mức giảm phần trăm cỡ đại ("-00 %") — font Bungee cực lớn
    const pctClean = toUpperVi(gsState.phonePct);
    if (pctClean) {
      const fsPct = fitScaledFontSize(ctx, pctClean, bungeeFont, 1270, 468, 120, 0.82);
      ctx.font = bungeeFont(fsPct);
      drawOpticallyCenteredText(ctx, pctClean, W / 2, 860, 0.82);
    }

    // 5. Khung chữ nhật mảnh "TÊN SẢN PHẨM"
    const pBoxY = 1164;
    const pBoxH = 89;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(barX, pBoxY, barW, pBoxH);
    }
    const prodClean = toUpperVi(String(gsState.productName || '').replace(/\r?\n+/g, ' '));
    if (prodClean) {
      const fsProd = fitScaledFontSize(ctx, prodClean, oswaldBoldFont, barW - 70, 62, 24, 0.92);
      ctx.font = oswaldBoldFont(fsProd);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, prodClean, W / 2, pBoxY + pBoxH / 2, 0.92);
    }

    // 6. Giá gốc gạch ngang ("00.000.000Đ") — Oswald Medium + thanh gạch dài vươn 2 bên
    const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
    const oldClean = toUpperVi(gsState.oldPriceText);
    if (oldClean) {
      const oldY = 1396;
      const oldFs = fitScaledFontSize(ctx, oldClean, oswaldMedFont, 1040, 152, 54, 0.95);
      ctx.font = oswaldMedFont(oldFs);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, oldClean, W / 2, oldY, 0.95);

      const tw = measureTextWidthSafe(ctx, oldClean, oldFs) * 0.95;
      const overhang = Math.min(115, Math.round(oldFs * 0.62));
      const sx1 = Math.max(70, Math.round(W / 2 - tw / 2 - overhang));
      const sx2 = Math.min(W - 70, Math.round(W / 2 + tw / 2 + overhang));
      const barThick = Math.max(9, Math.round(oldFs * 0.072));
      ctx.fillRect(sx1, Math.round(oldY - barThick / 2), sx2 - sx1, barThick);
    }

    // 7. Giá giảm cỡ đại ("00.000" lớn + ".000Đ" nhỏ căn đáy) — Bungee chuẩn ảnh mẫu
    const priceClean = toUpperVi(gsState.priceText);
    if (priceClean) {
      const baselineY = 1824;
      const splitMatch = priceClean.match(/^(.+?)(\.000[ĐD])$/);
      ctx.fillStyle = INK;
      if (splitMatch) {
        const mainPart = splitMatch[1];
        const suffixPart = splitMatch[2];
        const mainScaleX = 0.76;
        const sufScaleX = 0.82;
        const sufFs = Math.round(102 * Math.min(1.12, Math.max(0.85, userScale)));

        ctx.font = bungeeFont(sufFs);
        const wSuf = measureTextWidthSafe(ctx, suffixPart, sufFs) * sufScaleX;
        const gap = 12;
        const maxMainW = Math.min(1280, Math.round(1260 * Math.min(1.02, userScale))) - wSuf - gap;
        const mainFs = fitScaledFontSize(ctx, mainPart, bungeeFont, maxMainW, Math.min(330, Math.round(294 * userScale)), 84, mainScaleX);

        ctx.font = bungeeFont(mainFs);
        const wMain = measureTextWidthSafe(ctx, mainPart, mainFs) * mainScaleX;
        const totalW = wMain + gap + wSuf;
        const startX = (W - totalW) / 2;

        ctx.save();
        ctx.translate(startX, baselineY);
        ctx.scale(mainScaleX, 1);
        ctx.font = bungeeFont(mainFs);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(mainPart, 0, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(startX + wMain + gap, baselineY);
        ctx.scale(sufScaleX, 1);
        ctx.font = bungeeFont(sufFs);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(suffixPart, 0, 0);
        ctx.restore();
      } else {
        const mainScaleX = 0.76;
        const maxW = Math.min(1280, Math.round(1260 * Math.min(1.02, userScale)));
        const fsPrice = fitScaledFontSize(ctx, priceClean, bungeeFont, maxW, Math.min(310, Math.round(280 * userScale)), 76, mainScaleX);
        ctx.font = bungeeFont(fsPrice);
        drawOpticallyCenteredText(ctx, priceClean, W / 2, 1715, mainScaleX);
      }
    }

    // 8. Dòng chú thích dưới cùng ("KHUYẾN MÃI HOẶC ÁP DỤNG HOẶC LƯU Ý")
    const footClean = toUpperVi(gsState.footnote);
    if (footClean) {
      const fsFoot = fitScaledFontSize(ctx, footClean, oswaldBoldFont, W - 110, 46, 20, 0.90);
      ctx.font = oswaldBoldFont(fsFoot);
      ctx.fillStyle = INK;
      drawOpticallyCenteredText(ctx, footClean, W / 2, 1918, 0.90);
    }
  }

  // --------------------------------------------------------------------------
  // 3B. CALLIGRAPHY DIAMOND COMPOSITOR (STICKER XUÂN — 100% GIỐNG STICKER TẾT)
  // --------------------------------------------------------------------------

  function formatCalligTitleCase(line) {
    return String(line || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(word => {
        const chars = Array.from(word);
        if (chars.length === 0) return '';
        const first = chars[0].toLocaleUpperCase('vi-VN');
        const rest = chars.slice(1).join('').toLocaleLowerCase('vi-VN');
        return first + rest;
      })
      .join(' ');
  }

  function getCleanCalligLines(st) {
    const src = st || gsState;
    const raw = String(src.calligText == null ? '' : src.calligText);
    const lines = raw
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    if (src.calligTitleCase !== false) {
      return lines.map(formatCalligTitleCase);
    }
    return lines;
  }

  function isUsingOriginalCalligArtwork(st, v) {
    const variant = v || getActiveVariant();
    if (!isCalligDiamondVariant(variant)) return false;
    const src = st || gsState;
    if ((src.calligFont || 'original') !== 'original') return false;
    const lines = getCleanCalligLines(src);
    if (lines.length === 0) return true;
    if (lines.length !== 1) return false;
    const norm = lines[0].toLowerCase().normalize('NFC');
    const origWord = String(variant.originalArtworkWord || 'xuân').toLowerCase().normalize('NFC');
    return norm === origWord;
  }

  function getEffectiveCalligFontSpec(st, v) {
    const src = st || gsState;
    const variant = v || getActiveVariant();
    const fallbackKey = (variant && variant.fallbackCustomFont && GS_CALLIG_FONTS[variant.fallbackCustomFont])
      ? variant.fallbackCustomFont
      : 'ducthuy';
    const key = (src.calligFont === 'original' || !GS_CALLIG_FONTS[src.calligFont])
      ? fallbackKey
      : src.calligFont;
    return GS_CALLIG_FONTS[key];
  }

  async function ensureCalligFontsLoaded(fontSpec, sampleText) {
    try {
      if (document.fonts && typeof document.fonts.load === 'function') {
        const loads = [
          document.fonts.load(`${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} 120px "${fontSpec.family}"`, sampleText || 'Xuân Tết Phúc Lộc Thọ')
        ];
        if (fontSpec.fallbackFamily) {
          loads.push(document.fonts.load(`400 120px "${fontSpec.fallbackFamily}"`, '0123456789%/-.,!'));
        }
        await Promise.race([
          Promise.all(loads),
          new Promise(res => setTimeout(res, 2200))
        ]);
        if (document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise(res => setTimeout(res, 1000))
          ]);
        }
      }
    } catch (e) { }
  }

  function scanCalligInkMetrics(ctx, width, height, step) {
    const stride = step || 4;
    try {
      if (typeof ctx.getImageData !== 'function') return null;
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData && imgData.data ? imgData.data : null;
      if (!data) return null;
      let minX = width, maxX = -1, minY = height, maxY = -1;
      for (let y = 0; y < height; y += stride) {
        const rowOff = y * width * 4;
        for (let x = 0; x < width; x += stride) {
          if (data[rowOff + x * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) return null;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      let maxDiamondDist = 0;
      let maxCircleDist = 0;
      for (let y = minY; y <= maxY; y += stride) {
        const rowOff = y * width * 4;
        const dy = Math.abs(y - cy);
        const dy2 = dy * dy;
        for (let x = minX; x <= maxX; x += stride) {
          if (data[rowOff + x * 4 + 3] > 32) {
            const dx = Math.abs(x - cx);
            const d = dx + dy;
            if (d > maxDiamondDist) maxDiamondDist = d;
            const cr = Math.sqrt(dx * dx + dy2);
            if (cr > maxCircleDist) maxCircleDist = cr;
          }
        }
      }
      return { minX, maxX, minY, maxY, width: maxX - minX + 1, height: maxY - minY + 1, cx, cy, maxDiamondDist, maxCircleDist };
    } catch (e) {
      return null;
    }
  }

  function splitCalligLineIntoSegments(line, fontSpec, hasDigitAtlas) {
    const raw = String(line);
    const out = [];
    const digitParts = (fontSpec.useDigitAtlas && hasDigitAtlas)
      ? raw.split(/([0-9]+)/).filter(Boolean)
      : [raw];
    digitParts.forEach(part => {
      if (fontSpec.useDigitAtlas && hasDigitAtlas && /^[0-9]+$/.test(part)) {
        out.push({ type: 'digits', text: part });
        return;
      }
      if (!fontSpec.fallbackFamily || !fontSpec.fallbackPattern) {
        out.push({ type: 'text', text: part });
        return;
      }
      const subParts = part.split(fontSpec.fallbackPattern).filter(Boolean);
      subParts.forEach(sub => {
        out.push({ type: fontSpec.fallbackPattern.test(sub) ? 'symbol' : 'text', text: sub });
      });
    });
    return out;
  }

  function measureCalligDigitRunWidth(digitStr, digitH) {
    const gap = digitH * 0.08;
    let totalW = 0, count = 0;
    for (let i = 0; i < digitStr.length; i++) {
      const g = GS_THIENAN_DIGIT_ATLAS[digitStr[i]];
      if (!g) continue;
      totalW += (g.w / g.h) * digitH;
      count++;
    }
    if (count > 1) totalW += gap * (count - 1);
    return totalW;
  }

  function drawCalligDigitRun(ctx, digitAtlasImg, digitStr, startX, topY, digitH) {
    const gap = digitH * 0.08;
    let curX = startX;
    for (let i = 0; i < digitStr.length; i++) {
      const g = GS_THIENAN_DIGIT_ATLAS[digitStr[i]];
      if (!g) continue;
      const dw = (g.w / g.h) * digitH;
      ctx.drawImage(digitAtlasImg, g.x, g.y, g.w, g.h, curX, topY, dw, digitH);
      curX += dw + gap;
    }
  }

  function buildCalligCanvasFontString(fontSpec, fontSize, isFallback) {
    if (isFallback && fontSpec.fallbackFamily) {
      const fbSize = Math.round(fontSize * (fontSpec.fallbackScale || 1.0));
      return `400 ${fbSize}px "${fontSpec.fallbackFamily}", serif`;
    }
    const stack = fontSpec.fallbackFamily
      ? `"${fontSpec.family}", "${fontSpec.fallbackFamily}", serif`
      : `"${fontSpec.family}", serif`;
    return `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} ${fontSize}px ${stack}`;
  }

  function renderCalligLinesOnContext(ctx, lines, fontSpec, fontSize, centerX, centerY, fillColor, digitAtlasImg) {
    const hasDigitAtlas = Boolean(digitAtlasImg);
    const stepY = fontSize * (fontSpec.lineGap || 1.15);
    const firstY = centerY - ((lines.length - 1) * stepY) / 2;
    const digitH = fontSize * 0.78;
    ctx.save();
    ctx.fillStyle = fillColor;
    lines.forEach((line, idx) => {
      const lineY = firstY + idx * stepY;
      const segments = splitCalligLineIntoSegments(line, fontSpec, hasDigitAtlas);
      if (segments.length === 1 && segments[0].type === 'digits') {
        const totalW = measureCalligDigitRunWidth(segments[0].text, digitH);
        drawCalligDigitRun(ctx, digitAtlasImg, segments[0].text, centerX - totalW / 2, lineY - digitH / 2, digitH);
      } else if (segments.length === 1) {
        ctx.font = buildCalligCanvasFontString(fontSpec, fontSize, segments[0].type === 'symbol');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(segments[0].text, centerX, lineY);
      } else {
        const measured = segments.map(seg => {
          if (seg.type === 'digits') {
            return { type: 'digits', text: seg.text, width: measureCalligDigitRunWidth(seg.text, digitH) };
          }
          const fStr = buildCalligCanvasFontString(fontSpec, fontSize, seg.type === 'symbol');
          ctx.font = fStr;
          const m = ctx.measureText(seg.text);
          const w = (m && typeof m.width === 'number') ? m.width : (seg.text.length * fontSize * 0.55);
          return { type: seg.type, text: seg.text, fontStr: fStr, width: w };
        });
        const totalW = measured.reduce((sum, item) => sum + item.width, 0);
        let curX = centerX - totalW / 2;
        const baselineY = lineY + fontSize * 0.28;
        measured.forEach(item => {
          if (item.type === 'digits') {
            drawCalligDigitRun(ctx, digitAtlasImg, item.text, curX, baselineY - digitH * 0.94, digitH);
          } else {
            ctx.font = item.fontStr;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(item.text, curX, baselineY);
          }
          curX += item.width;
        });
      }
    });
    ctx.restore();
  }

  function computeCalligFallbackFontSize(ctx, lines, fontSpec, userScalePct) {
    const scaleFactor = clampInt(userScalePct, 55, 135, 135) / 100;
    const maxChars = Math.max(...lines.map(l => l.length), 1);
    let fs = lines.length === 1
      ? (maxChars <= 4 ? 540 : 380)
      : Math.max(150, Math.floor(620 / lines.length));
    fs = Math.round(fs * scaleFactor);
    const SAFE_RADIUS = 695;
    const lineGap = fontSpec.lineGap || 1.14;
    while (fs > 64) {
      ctx.font = `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} ${fs}px "${fontSpec.family}", serif`;
      const stepY = fs * lineGap;
      const totalH = (lines.length - 1) * stepY + fs;
      let ok = totalH <= 1100;
      if (ok) {
        const y0 = 1000 - ((lines.length - 1) * stepY) / 2;
        for (let i = 0; i < lines.length; i++) {
          const w = (ctx.measureText(lines[i]).width) || (lines[i].length * fs * 0.55);
          const dy = Math.abs(y0 + i * stepY - 1000) + fs * 0.45;
          if (w > Math.max(0, 2 * (SAFE_RADIUS - dy))) {
            ok = false;
            break;
          }
        }
      }
      if (ok) break;
      fs = Math.floor(fs * 0.92);
    }
    return fs;
  }

  function drawCalligDiamondCanvas(canvas, frameImg, digitAtlasImg, st, v) {
    canvas.width = GS_CANVAS_SIZE;
    canvas.height = GS_CANVAS_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);
    if (frameImg) ctx.drawImage(frameImg, 0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);

    const lines = getCleanCalligLines(st);
    if (lines.length === 0) return;

    const variant = v || getActiveVariant();
    const isCircleFrame = isDecorCircleVariant(variant);
    const fontSpec = getEffectiveCalligFontSpec(st, variant);
    const inkColor = '#000000';
    const userScale = clampInt(st.calligScale, 55, 135, 135) / 100;

    const probeSize = 1200;
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = probeSize;
    probeCanvas.height = probeSize;
    const pctx = probeCanvas.getContext('2d');
    const probeFs = lines.length === 1 ? 210 : Math.max(84, Math.floor(260 / lines.length));
    renderCalligLinesOnContext(pctx, lines, fontSpec, probeFs, probeSize / 2, probeSize / 2, inkColor, digitAtlasImg);
    const probeMetrics = scanCalligInkMetrics(pctx, probeSize, probeSize, 4);
    const measuredDist = probeMetrics
      ? (isCircleFrame ? (probeMetrics.maxCircleDist || probeMetrics.maxDiamondDist) : probeMetrics.maxDiamondDist)
      : 0;

    if (probeMetrics && measuredDist > 10) {
      const targetRadius = isCircleFrame
        ? Math.min(820, 725 * userScale)
        : Math.min(800, 695 * userScale);
      const rawScale = targetRadius / measuredDist;
      const finalFs = clampInt(Math.round(probeFs * rawScale), 56, 980, 320);

      const inkCanvasSize = 2400;
      const inkCanvas = document.createElement('canvas');
      inkCanvas.width = inkCanvasSize;
      inkCanvas.height = inkCanvasSize;
      const ictx = inkCanvas.getContext('2d');
      renderCalligLinesOnContext(ictx, lines, fontSpec, finalFs, inkCanvasSize / 2, inkCanvasSize / 2, inkColor, digitAtlasImg);
      const finalMetrics = scanCalligInkMetrics(ictx, inkCanvasSize, inkCanvasSize, 4);
      if (finalMetrics) {
        ctx.drawImage(inkCanvas, Math.round(GS_CANVAS_SIZE / 2 - finalMetrics.cx), Math.round(GS_CANVAS_SIZE / 2 - finalMetrics.cy));
      } else {
        ctx.drawImage(inkCanvas, (GS_CANVAS_SIZE - inkCanvasSize) / 2, (GS_CANVAS_SIZE - inkCanvasSize) / 2);
      }
    } else {
      const fallbackFs = computeCalligFallbackFontSize(ctx, lines, fontSpec, st.calligScale);
      renderCalligLinesOnContext(ctx, lines, fontSpec, fallbackFs, GS_CANVAS_SIZE / 2, GS_CANVAS_SIZE / 2, inkColor, digitAtlasImg);
    }
  }

  function setCacheDataUrl(key, normalUrl, rotUrl) {
    if (gsDataUrlCache.size >= 64) {
      const oldest = gsDataUrlCache.keys().next().value;
      if (oldest !== undefined) gsDataUrlCache.delete(oldest);
    }
    gsDataUrlCache.set(key, { normal: normalUrl, rotated: rotUrl || '' });
  }

  function withEffectiveState(stateObj, fn) {
    const prev = gsState;
    gsState = stateObj;
    try {
      return fn();
    } finally {
      gsState = prev;
    }
  }

  async function ensureGiaSocDataUrl(wantRotated90, stateOverride) {
    const v = getActiveVariant();
    const st = stateOverride || gsState;
    const cacheKey = JSON.stringify({
      v: v.id,
      h: st.heading,
      p: st.productName,
      op: st.oldPriceText,
      pr: st.priceText,
      et: st.eventTitle,
      db: st.dateBanner,
      cn: st.categoryName,
      pl: st.promoLabel,
      fn: st.footnote,
      c1: st.circleLine1,
      c2: st.circleLine2,
      c3: st.circleLine3,
      cs: st.circleSub,
      cf1: st.circleFoot1,
      cf2: st.circleFoot2,
      lt1: st.laptopTopTitle,
      lp1: st.laptopTopPrice,
      lt2: st.laptopBotTitle,
      kb1: st.kmBox1,
      kb2: st.kmBox2,
      kb3: st.kmBox3,
      kb4: st.kmBox4,
      bn: st.badgeName,
      bd: st.badgeDept,
      pp: st.phonePct,
      ct: st.calligText,
      cf: st.calligFont,
      ctc: st.calligTitleCase,
      cscl: st.calligScale,
      ps: st.priceScale,
      bb: st.showBrandBar,
      st: st.showTime,
      tl: st.timeLabel,
      tv: st.timeValue,
      bg: st.bgMode
    });

    const cached = gsDataUrlCache.get(cacheKey);
    if (cached && cached.normal) {
      return (wantRotated90 && cached.rotated) ? cached.rotated : cached.normal;
    }

    const sample = `${st.heading} ${st.productName} ${st.oldPriceText} ${st.priceText} ${st.eventTitle} ${st.dateBanner} ${st.categoryName} ${st.promoLabel} ${st.footnote} ${st.circleLine1} ${st.circleLine2} ${st.circleLine3} ${st.circleSub} ${st.circleFoot1} ${st.circleFoot2} ${st.laptopTopTitle} ${st.laptopTopPrice} ${st.laptopBotTitle} ${st.kmBox1} ${st.kmBox2} ${st.kmBox3} ${st.kmBox4} ${st.badgeName} ${st.badgeDept} ${st.phonePct} ${st.timeLabel} ${st.timeValue}`;

    if (isCalligDiamondVariant(v)) {
      if (isUsingOriginalCalligArtwork(st, v)) {
        const artImg = await loadGsImage(v.artUrl || GS_XUAN_URL);
        const canvas = document.createElement('canvas');
        canvas.width = GS_CANVAS_SIZE;
        canvas.height = GS_CANVAS_SIZE;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);
        ctx.drawImage(artImg, 0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);
        const dataUrl = canvas.toDataURL('image/png');
        setCacheDataUrl(cacheKey, dataUrl, '');
        return dataUrl;
      }
      const lines = getCleanCalligLines(st);
      const fontSpec = getEffectiveCalligFontSpec(st, v);
      const needsDigitAtlas = Boolean(fontSpec.useDigitAtlas && /[0-9]/.test(lines.join('')));
      const [frameImg, digitAtlasImg] = await Promise.all([
        loadGsImage(v.frameUrl || GS_TET_FRAME_URL),
        needsDigitAtlas ? loadGsImage(GS_THIENAN_DIGITS_URL).catch(() => null) : Promise.resolve(null),
        ensureCalligFontsLoaded(fontSpec, lines.join(' '))
      ]);
      const canvas = document.createElement('canvas');
      drawCalligDiamondCanvas(canvas, frameImg, digitAtlasImg, st, v);
      const dataUrl = canvas.toDataURL('image/png');
      setCacheDataUrl(cacheKey, dataUrl, '');
      return dataUrl;
    }

    if (isDecorVariant(v)) {
      const artImg = await loadGsImage(v.artUrl || GS_TRANGTRI_URL);
      const canvas = document.createElement('canvas');
      canvas.width = GS_CANVAS_SIZE;
      canvas.height = GS_CANVAS_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);
      ctx.drawImage(artImg, 0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);
      const dataUrl = canvas.toDataURL('image/png');
      setCacheDataUrl(cacheKey, dataUrl, '');
      return dataUrl;
    }

    if (isBadgeVariant(v)) {
      const [runningManImg] = await Promise.all([
        st.showBrandBar ? loadGsImage(GS_RUNNINGMAN_URL).catch(() => null) : Promise.resolve(null),
        ensureGsFontsLoaded(sample)
      ]);
      const canvas = document.createElement('canvas');
      withEffectiveState(st, () => drawBangTenCanvas(canvas, runningManImg));
      const dataUrl = canvas.toDataURL('image/png');
      setCacheDataUrl(cacheKey, dataUrl, '');
      return dataUrl;
    }

    if (isCircleVariant(v)) {
      const [emblemImg] = await Promise.all([
        st.showBrandBar ? loadGsImage(GS_CIRCLE_EMBLEM_URL).catch(() => null) : Promise.resolve(null),
        ensureGsFontsLoaded(sample)
      ]);
      const canvas = document.createElement('canvas');
      withEffectiveState(st, () => drawCircleStickerCanvas(canvas, emblemImg, v));
      const dataUrl = canvas.toDataURL('image/png');
      setCacheDataUrl(cacheKey, dataUrl, '');
      return dataUrl;
    }

    if (isRectVariant(v)) {
      const needBrandBar = !isLaptopHssvVariant(v) && !isLaptopKm4Variant(v) && !isCard7x10Variant(v) && st.showBrandBar;
      const [brandBarImg] = await Promise.all([
        needBrandBar ? loadGsImage(GS_BRANDBAR_URL).catch(() => null) : Promise.resolve(null),
        ensureGsFontsLoaded(sample)
      ]);
      const canvas = document.createElement('canvas');
      withEffectiveState(st, () => {
        if (isCard7x10Variant(v)) {
          drawCard7x10Canvas(canvas);
        } else if (isLaptopKm4Variant(v)) {
          drawLaptopKm4Canvas(canvas);
        } else if (isLaptopHssvVariant(v)) {
          drawLaptopHssvCanvas(canvas);
        } else if (isGioVangVariant(v)) {
          drawGioVangCanvas(canvas, brandBarImg);
        } else if (isRectPortraitVariant(v)) {
          drawEventPortraitCanvas(canvas, brandBarImg);
        } else {
          drawSaleLandscapeCanvas(canvas, brandBarImg, v);
        }
      });
      const dataUrl = canvas.toDataURL('image/png');
      const rotCanvas = rotateCanvas90Cw(canvas, v.rotateDir === -1 ? -1 : 1);
      const rotDataUrl = rotCanvas.toDataURL('image/png');
      setCacheDataUrl(cacheKey, dataUrl, rotDataUrl);
      return wantRotated90 ? rotDataUrl : dataUrl;
    }

    const [frameImg, brandBarImg] = await Promise.all([
      loadGsImage(GS_FRAME_URL),
      st.showBrandBar ? loadGsImage(GS_BRANDBAR_URL).catch(() => null) : Promise.resolve(null),
      ensureGsFontsLoaded(sample)
    ]);

    const canvas = document.createElement('canvas');
    withEffectiveState(st, () => {
      canvas.width = GS_CANVAS_SIZE;
      canvas.height = GS_CANVAS_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);

      // 1. Nền vàng nổi bật (tuỳ chọn) bên trong bát giác — mặc định 'bw' giữ nền trong suốt 100%
      if (gsState.bgMode === 'yellow') {
        ctx.save();
        traceOctagonPath(ctx, GS_CANVAS_SIZE / 2, GS_CANVAS_SIZE / 2, GS_OCT_RADIUS);
        ctx.fillStyle = '#FFE600';
        ctx.fill();
        ctx.restore();
      }

      // 2. Vẽ khung bát giác viền đen đôi + huy hiệu chóp trên chuẩn 100%
      ctx.drawImage(frameImg, 0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);

      // 3. Vẽ thanh logo thegioididong.com | Điện máy XANH (nếu bật)
      const BAR_W = 1220;
      const BAR_H = 136;
      const BAR_Y = 1389;
      if (gsState.showBrandBar && brandBarImg) {
        ctx.drawImage(brandBarImg, Math.round((GS_CANVAS_SIZE - BAR_W) / 2), BAR_Y, BAR_W, BAR_H);
      }

      const INK = '#000000';
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;

      // 4. Dòng tiêu đề chính ("GIÁ SỐC" / "GIẢM SỐC") — mặc định IN HOA chuẩn tiếng Việt
      const headingClean = toUpperVi(gsState.heading);
      if (headingClean) {
        const headingFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
        const headingFs = fitSingleLineFontSize(ctx, headingClean, headingFont, 1080, 162, 74, 0);
        ctx.font = headingFont(headingFs);
        drawTrackedText(ctx, headingClean, 1000, 495, 0, 3);
      }

      // 5. Tên sản phẩm ("TÊN SẢN PHẨM", "BÌNH ĐUN SIÊU TỐC") — mặc định IN HOA, UTM Impact nén nhẹ ngang 0.85x
      const prodLines = String(gsState.productName || '')
        .split(/\r?\n/)
        .map(s => toUpperVi(s))
        .filter(Boolean)
        .slice(0, 2);

      if (prodLines.length === 1) {
        const line = prodLines[0];
        const condX = 0.85;
        const prodFont = (fs) => `400 ${fs}px "UTM Impact", "Anton", sans-serif`;
        const prodFs = fitSingleLineFontSize(ctx, line, prodFont, 1280 / condX, 106, 48, 0);
        ctx.save();
        ctx.translate(1000, 682);
        ctx.scale(condX, 1);
        ctx.font = prodFont(prodFs);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(line, 0, 0);
        ctx.restore();
      } else if (prodLines.length === 2) {
        const condX = 0.85;
        const prodFont = (fs) => `400 ${fs}px "UTM Impact", "Anton", sans-serif`;
        const fs1 = fitSingleLineFontSize(ctx, prodLines[0], prodFont, 1240 / condX, 78, 42, 0);
        const fs2 = fitSingleLineFontSize(ctx, prodLines[1], prodFont, 1340 / condX, 78, 42, 0);
        const prodFs = Math.min(fs1, fs2);
        const stepY = prodFs * 1.06;
        ctx.save();
        ctx.font = prodFont(prodFs);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        prodLines.forEach((line, i) => {
          const y = 682 + (i - 0.5) * stepY;
          ctx.save();
          ctx.translate(1000, y);
          ctx.scale(condX, 1);
          ctx.fillText(line, 0, 0);
          ctx.restore();
        });
        ctx.restore();
      }

      // 6. Vùng giá trung tâm theo đúng từng mẫu sticker (mặc định IN HOA: k -> K, đ -> Đ)
      const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
      const shiftDown = gsState.showBrandBar ? 0 : (gsState.showTime ? 55 : 95);
      const oldPriceClean = toUpperVi(gsState.oldPriceText);
      const priceClean = toUpperVi(gsState.priceText);

      if (v.priceStyle === 'strike_avo') {
        const oldY = 898 + shiftDown;
        const newY = 1170 + shiftDown;
        drawStrikePrice(
          ctx,
          oldPriceClean,
          oldY,
          (fs) => `400 ${fs}px "UTM Avo", "Plus Jakarta Sans", sans-serif`,
          Math.min(1440, Math.round(1340 * userScale)),
          Math.min(245, Math.round(220 * userScale)),
          88
        );
        if (priceClean) {
          const newFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
          const newFs = fitSingleLineFontSize(
            ctx,
            priceClean,
            newFont,
            Math.min(1540, Math.round(1450 * userScale)),
            Math.min(300, Math.round(268 * userScale)),
            100,
            0
          );
          ctx.font = newFont(newFs);
          drawTrackedText(ctx, priceClean, 1000, newY, 0, Math.max(4, Math.round(newFs * 0.036)));
        }
      } else if (v.priceStyle === 'strike_condensed') {
        const oldY = 898 + shiftDown;
        const newY = 1170 + shiftDown;
        drawStrikePrice(
          ctx,
          oldPriceClean,
          oldY,
          (fs) => `500 ${fs}px "Oswald", sans-serif`,
          Math.min(1440, Math.round(1350 * userScale)),
          Math.min(245, Math.round(218 * userScale)),
          88
        );
        if (priceClean) {
          const newFont = (fs) => `700 ${fs}px "Oswald", sans-serif`;
          const newFs = fitSingleLineFontSize(
            ctx,
            priceClean,
            newFont,
            Math.min(1560, Math.round(1480 * userScale)),
            Math.min(315, Math.round(282 * userScale)),
            100,
            0
          );
          ctx.font = newFont(newFs);
          drawTrackedText(ctx, priceClean, 1000, newY, 0, Math.max(3, Math.round(newFs * 0.018)));
        }
      } else if (v.priceStyle === 'percent') {
        drawPercentPrice(ctx, priceClean, 1055 + shiftDown, userScale);
      } else {
        if (priceClean) {
          const maxPriceW = Math.min(1520, Math.round(1380 * userScale));
          const baseMaxFs = Math.min(545, Math.round(510 * userScale));
          const trackPx = priceClean.length <= 4 ? 18 : (priceClean.length <= 6 ? 10 : 4);
          const priceFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
          const priceFs = fitSingleLineFontSize(ctx, priceClean, priceFont, maxPriceW, baseMaxFs, 120, trackPx);
          const strokeW = Math.max(4, Math.round(priceFs * 0.032));
          const priceCenterY = gsState.showBrandBar ? 1068 : (gsState.showTime ? 1135 : 1185);

          ctx.font = priceFont(priceFs);
          drawTrackedText(ctx, priceClean, 1000, priceCenterY, trackPx, strokeW);
        }
      }

      // 7. Thời gian áp dụng (2 dòng cuối) — mặc định IN HOA, UTM Avo Regular
      if (gsState.showTime) {
        const lbl = toUpperVi(gsState.timeLabel);
        const val = toUpperVi(gsState.timeValue);
        const timeFont = (fs) => `400 ${fs}px "UTM Avo", "Plus Jakarta Sans", sans-serif`;

        if (lbl && val) {
          const fsLbl = fitSingleLineFontSize(ctx, lbl, timeFont, 920, 66, 36, 0);
          const fsVal = fitSingleLineFontSize(ctx, val, timeFont, 760, 66, 36, 0);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = timeFont(fsLbl);
          ctx.fillText(lbl, 1000, 1612);
          ctx.font = timeFont(fsVal);
          ctx.fillText(val, 1000, 1700);
        } else if (lbl || val) {
          const single = lbl || val;
          const fsSingle = fitSingleLineFontSize(ctx, single, timeFont, 880, 68, 38, 0);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = timeFont(fsSingle);
          ctx.fillText(single, 1000, 1650);
        }
      }
    });

    const dataUrl = canvas.toDataURL('image/png');
    setCacheDataUrl(cacheKey, dataUrl, '');
    return dataUrl;
  }

  async function resolveSlotImagesForPage(wantRotated90) {
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    if (countCustomizedSlots(perPage) === 0) {
      const url = await ensureGiaSocDataUrl(wantRotated90, gsState);
      return Array.from({ length: perPage }, () => url);
    }
    const urls = [];
    for (let i = 0; i < perPage; i++) {
      urls.push(await ensureGiaSocDataUrl(wantRotated90, getEffectiveSlotState(i)));
    }
    return urls;
  }

  // --------------------------------------------------------------------------
  // 4. HTML BUILDERS & LIVE A4 PREVIEW (VIỀN CẮT NÉT ĐỨT CÁCH ĐÚNG 2MM)
  // --------------------------------------------------------------------------

  function buildGsCutOctSvg(sizeMm) {
    const offsetMm = 2 / Math.cos(Math.PI / 8);
    const radUnits = 490 + (offsetMm / sizeMm) * 1000;
    const pts = [];
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + k * (Math.PI / 4);
      pts.push(`${(500 + radUnits * Math.cos(a)).toFixed(2)},${(500 + radUnits * Math.sin(a)).toFixed(2)}`);
    }
    const sw = ((0.38 / sizeMm) * 1000).toFixed(2);
    const dash = ((2.4 / sizeMm) * 1000).toFixed(2);
    const gap = ((1.8 / sizeMm) * 1000).toFixed(2);
    return `<svg class="gs-cut-oct-svg" viewBox="0 0 1000 1000" overflow="visible" preserveAspectRatio="none" aria-hidden="true">
           <polygon points="${pts.join(' ')}" fill="none" stroke="#64748b" stroke-width="${sw}" stroke-dasharray="${dash},${gap}" />
         </svg>`;
  }

  function buildGsCutRectSvg(wMm, hMm) {
    return `<svg class="gs-cut-oct-svg" viewBox="0 0 ${wMm} ${hMm}" overflow="visible" preserveAspectRatio="none" aria-hidden="true">
           <rect x="-2" y="-2" width="${wMm + 4}" height="${hMm + 4}" fill="none" stroke="#64748b" stroke-width="0.38" stroke-dasharray="2.4,1.8" />
         </svg>`;
  }

  function buildGsCutCircleSvg(sizeMm) {
    const radUnits = 490 + (2 / sizeMm) * 1000;
    const sw = ((0.38 / sizeMm) * 1000).toFixed(2);
    const dash = ((2.4 / sizeMm) * 1000).toFixed(2);
    const gap = ((1.8 / sizeMm) * 1000).toFixed(2);
    return `<svg class="gs-cut-oct-svg" viewBox="0 0 1000 1000" overflow="visible" preserveAspectRatio="none" aria-hidden="true">
           <circle cx="500" cy="500" r="${radUnits.toFixed(2)}" fill="none" stroke="#64748b" stroke-width="${sw}" stroke-dasharray="${dash},${gap}" />
         </svg>`;
  }

  function buildGsCutDiamondSvg(sizeMm) {
    // Mép ngoài viền đen hình thoi nằm ở bán kính 491.515/1000 * sizeMm; dịch vuông góc ra ngoài đúng 2mm => + 2*sqrt(2) mm
    const radUnits = 491.515 + ((2 * Math.SQRT2) / sizeMm) * 1000;
    const pTop = `500,${(500 - radUnits).toFixed(2)}`;
    const pRight = `${(500 + radUnits).toFixed(2)},500`;
    const pBot = `500,${(500 + radUnits).toFixed(2)}`;
    const pLeft = `${(500 - radUnits).toFixed(2)},500`;
    const sw = ((0.38 / sizeMm) * 1000).toFixed(2);
    const dash = ((2.4 / sizeMm) * 1000).toFixed(2);
    const gap = ((1.8 / sizeMm) * 1000).toFixed(2);
    return `<svg class="gs-cut-oct-svg" viewBox="0 0 1000 1000" overflow="visible" preserveAspectRatio="none" aria-hidden="true">
           <polygon points="${pTop} ${pRight} ${pBot} ${pLeft}" fill="none" stroke="#64748b" stroke-width="${sw}" stroke-dasharray="${dash},${gap}" />
         </svg>`;
  }

  function buildInlineOverlayHtml(slotIdx, wMm, hMm, dims) {
    const v = getActiveVariant();
    const spots = getInlineHotspotsForVariant(v);
    const rot90 = !!(dims && dims.rotate90);
    const rotDir = v.rotateDir === -1 ? -1 : 1;
    const items = spots.map(sp => {
      const box = mapHotspotToSlotCoords(sp, rot90, rotDir);
      const boxHMm = (box.height / 100) * hMm;
      const fsMm = Math.max(2.6, Math.min(18, boxHMm * (sp.fsRatio || 0.55)));
      const darkCls = sp.darkBg ? ' is-dark-bg' : '';
      const rotCls = box.rotated ? ' is-rotated-box' : '';
      const tip = `Bấm để nhập trực tiếp ${sp.label} (Ô #${slotIdx + 1})`;
      return `<div class="gs-inline-hotspot${darkCls}${rotCls}" data-slot-index="${slotIdx}" data-slot-key="${escapeHtml(sp.key)}" data-font="${escapeHtml(sp.font || 'avo-bold')}" data-fs-mm="${fsMm.toFixed(2)}" data-multiline="${sp.multiline ? '1' : '0'}" data-autoclear="${sp.autoClear ? '1' : '0'}" title="${escapeHtml(tip)}" style="left:${box.left.toFixed(2)}%;top:${box.top.toFixed(2)}%;width:${box.width.toFixed(2)}%;height:${box.height.toFixed(2)}%;"></div>`;
    }).join('');
    const resetBtn = hasSlotOverride(slotIdx)
      ? `<button type="button" class="gs-slot-reset-dot" data-reset-slot="${slotIdx}" title="Đặt lại Ô #${slotIdx + 1} về mẫu chung" aria-label="Đặt lại ô ${slotIdx + 1}">↺</button>`
      : '';
    return `<div class="gs-inline-overlay" data-slot-index="${slotIdx}">${items}${resetBtn}</div>`;
  }

  function buildGsSlotHtml(wMm, hMm, imgSrc, slotIdx, isInteractive, dims) {
    const v = getActiveVariant();
    const isDiamond = isDecorDiamondVariant(v);
    const isCircle = isCircleVariant(v) || isDecorCircleVariant(v);
    const isRect = isRectVariant(v) && !isDiamond && !isDecorCircleVariant(v);
    const cutSvg = gsState.showCutGuides
      ? (isDiamond
        ? buildGsCutDiamondSvg(wMm)
        : (isCircle ? buildGsCutCircleSvg(wMm) : (isRect ? buildGsCutRectSvg(wMm, hMm) : buildGsCutOctSvg(wMm))))
      : '';
    const slotState = isInteractive ? getEffectiveSlotState(slotIdx) : gsState;
    const altText = isCalligDiamondVariant(v)
      ? (getCleanCalligLines(slotState).join(' ') || v.defaultCalligText || 'Tết')
      : (isBadgeVariant(v) ? (slotState.badgeName || 'Bảng tên') : (slotState.priceText || ''));
    const alt = `Sticker ${escapeHtml(v.crumbTitle || '')} ${escapeHtml(altText)}`;

    if (isInteractive) {
      const customized = hasSlotOverride(slotIdx);
      const isEditing = activeEditSlot === slotIdx;
      const cls = `gs-sticker-slot is-editable-slot${customized ? ' has-slot-override' : ''}${isEditing ? ' is-editing-slot' : ''}`;
      return `
      <div class="${cls}" data-slot-index="${slotIdx}" style="width: ${wMm}mm; height: ${hMm}mm;">
        <img class="gs-oct-img" src="${escapeHtml(imgSrc)}" alt="${alt}">
        ${cutSvg}
        ${buildInlineOverlayHtml(slotIdx, wMm, hMm, dims)}
      </div>
    `;
    }

    return `
      <div class="gs-sticker-slot" style="width: ${wMm}mm; height: ${hMm}mm;">
        <img class="gs-oct-img" src="${escapeHtml(imgSrc)}" alt="${alt}">
        ${cutSvg}
      </div>
    `;
  }

  function buildGsA4PageHtml(imgOrUrls, isInteractive) {
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const dims = getGsActiveSlotDims();
    const pageDims = getGsPageDims();
    let slots = '';
    for (let i = 0; i < perPage; i++) {
      const src = Array.isArray(imgOrUrls) ? (imgOrUrls[i] || imgOrUrls[0] || '') : imgOrUrls;
      slots += buildGsSlotHtml(dims.wMm, dims.hMm, src, i, !!isInteractive, dims);
    }
    const shapeCls = isBadgeVariant(v)
      ? ' shape-rect shape-badge'
      : (isDecorVariant(v)
        ? ' shape-rect shape-decor'
        : (isCard7x10Variant(v)
          ? ' shape-rect shape-card-7x10'
          : (isRectPortraitVariant(v)
            ? ' shape-rect shape-rect-portrait'
            : (isRectLandscapeVariant(v) ? ' shape-rect shape-rect-landscape' : ''))));
    const orientCls = pageDims.isLandscape ? ' is-page-landscape' : '';
    const pageMeta = isInteractive ? ` data-variant="${escapeHtml(v.id)}" data-cut="${gsState.showCutGuides ? '1' : '0'}" data-showtime="${gsState.showTime ? '1' : '0'}"` : '';
    return `<div class="gs-a4-page layout-${perPage}${shapeCls}${orientCls}"${pageMeta}>${slots}</div>`;
  }

  function updateSlotHintBar() {
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const isDirectOnly = !!v.directOnly;
    const customCnt = countCustomizedSlots(perPage);

    const directBar = document.getElementById('gsDirectActionBar');
    if (directBar && directBar.classList) {
      directBar.classList.toggle('hidden', !isDirectOnly);
    }
    if (isDirectOnly) {
      const dHint = document.getElementById('gsDirectHintText');
      if (dHint) {
        dHint.textContent = isDecorVariant(v)
          ? 'Bản in trắng đen nền trong suốt — chọn số lượng hình trên trang A4 đứng rồi bấm IN NGAY'
          : (perPage > 1
            ? 'Bấm trực tiếp vào chữ hoặc giá trên từng sticker để sửa riêng (Tab chuyển dòng)'
            : 'Bấm trực tiếp vào chữ hoặc giá trên sticker để sửa ngay (Tab chuyển dòng)');
      }
      const dPills = document.getElementById('gsDirectLayoutPills');
      const allowed = Array.isArray(v.allowedLayouts) ? v.allowedLayouts : [];
      if (dPills) {
        const showPills = allowed.length > 1;
        if (dPills.classList) dPills.classList.toggle('hidden', !showPills);
        if (showPills) {
          dPills.innerHTML = allowed.map(n => {
            const lbl = isDecorVariant(v)
              ? `${n} cái / A4`
              : ((isBadgeVariant(v) && n === 20) ? '20 thẻ (Đầy A4)' : `${n} thẻ`);
            return `<button type="button" class="gs-direct-layout-pill${perPage === n ? ' active' : ''}" data-per-page="${n}">${lbl}</button>`;
          }).join('');
        } else {
          dPills.innerHTML = '';
        }
      }
      const dCount = document.getElementById('gsDirectCustomCountBadge');
      if (dCount) {
        dCount.textContent = `Đã sửa riêng ${customCnt}/${perPage} ô`;
        if (dCount.classList) dCount.classList.toggle('hidden', perPage <= 1 || customCnt === 0);
      }
      const dClone = document.getElementById('gsBtnDirectCloneToAll');
      if (dClone) {
        if (dClone.classList) dClone.classList.toggle('hidden', perPage <= 1 || customCnt === 0);
        dClone.innerHTML = `<i class="fa-solid fa-clone"></i> Nhân bản cả ${perPage} ô`;
      }
      const dReset = document.getElementById('gsBtnDirectResetAll');
      if (dReset && dReset.classList) {
        dReset.classList.toggle('hidden', perPage <= 1 || customCnt === 0);
      }
    }

    const hintBar = document.getElementById('gsSlotHintBar');
    if (hintBar && hintBar.classList) {
      hintBar.classList.toggle('hidden', isDirectOnly || perPage <= 1);
    }
    const countBadge = document.getElementById('gsSlotCustomCountBadge');
    if (countBadge) {
      countBadge.textContent = `Đã sửa riêng ${customCnt}/${perPage} ô`;
      if (countBadge.classList) countBadge.classList.toggle('hidden', customCnt === 0);
    }
    const resetAllBtn = document.getElementById('gsBtnResetAllSlots');
    if (resetAllBtn && resetAllBtn.classList) {
      resetAllBtn.classList.toggle('hidden', customCnt === 0);
    }
  }

  function syncSlotEditorActiveControls() {
    if (activeEditSlot === null) return;
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const eff = getEffectiveSlotState(activeEditSlot);
    const titleEl = document.getElementById('gsSlotEditorTitle');
    if (titleEl) {
      titleEl.textContent = perPage > 1
        ? `Đang sửa riêng: Sticker #${activeEditSlot + 1} / ${perPage}`
        : `Chỉnh sửa trực tiếp: ${v.crumbTitle}`;
    }
    const btnResetOne = document.getElementById('gsBtnResetCurrentSlot');
    if (btnResetOne && btnResetOne.classList) {
      btnResetOne.classList.toggle('hidden', perPage <= 1 || !hasSlotOverride(activeEditSlot));
    }
    const btnCopyAll = document.getElementById('gsBtnCopySlotToAll');
    if (btnCopyAll && btnCopyAll.classList) {
      btnCopyAll.classList.toggle('hidden', perPage <= 1);
    }
    const btnNext = document.getElementById('gsBtnNextSlot');
    if (btnNext && btnNext.classList) {
      btnNext.classList.toggle('hidden', perPage <= 1);
    }
    const tabsEl = document.getElementById('gsSlotEditorTabs');
    if (tabsEl && typeof tabsEl.querySelectorAll === 'function') {
      tabsEl.querySelectorAll('.gs-slot-tab-btn').forEach(btn => {
        const idx = parseInt(btn.dataset.slotIndex, 10);
        btn.classList.toggle('active', idx === activeEditSlot);
        btn.classList.toggle('is-customized', hasSlotOverride(idx));
      });
    }
    const fieldsEl = document.getElementById('gsSlotEditorFields');
    if (fieldsEl && typeof fieldsEl.querySelectorAll === 'function') {
      fieldsEl.querySelectorAll('[data-slot-key]').forEach(inp => {
        const k = inp.dataset.slotKey;
        if (document.activeElement !== inp && k) {
          inp.value = eff[k] || '';
        }
      });
    }
  }

  function renderSlotEditorPanel() {
    // Khung sửa rời luôn ẩn — người dùng nhập trực tiếp ngay trên từng vùng chữ/giá của sticker
    const panel = document.getElementById('gsSlotEditorPanel');
    if (panel && panel.classList) {
      panel.classList.add('hidden');
    }
  }

  function commitInlineFieldEditor(restoreIfUntouched) {
    if (!activeInlineEdit) return;
    const ed = activeInlineEdit;
    activeInlineEdit = null;
    activeEditSlot = null;

    if (restoreIfUntouched && ed.autoClear && !ed.userEdited && ed.inputEl && ed.inputEl.value === '') {
      // Người dùng chỉ bấm nhầm vào ô giá rồi rời đi không gõ gì -> giữ nguyên giá cũ
    } else if (ed.inputEl && ed.userEdited) {
      setSlotFieldValue(ed.slotIdx, ed.key, ed.inputEl.value);
    }

    if (ed.hotspotEl) {
      if (ed.hotspotEl.classList) ed.hotspotEl.classList.remove('is-active-inline');
      ed.hotspotEl.innerHTML = '';
    }
    const stage = document.getElementById('gsPreviewStage');
    if (stage && typeof stage.querySelectorAll === 'function') {
      stage.querySelectorAll('.gs-sticker-slot.is-editing-slot').forEach(el => {
        if (el.classList) el.classList.remove('is-editing-slot');
      });
    }
    saveGsState();
    renderGiaSocTab();
  }

  function openInlineFieldEditor(slotIdx, key, hotspotEl) {
    if (!GS_CONTENT_KEYS.includes(key)) return;
    if (activeInlineEdit) {
      if (activeInlineEdit.slotIdx === slotIdx && activeInlineEdit.key === key) return;
      commitInlineFieldEditor(true);
    }

    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const idx = clampInt(slotIdx, 0, Math.max(0, perPage - 1), 0);
    const eff = getEffectiveSlotState(idx);
    const prevValue = eff[key] || '';
    const autoClear = GS_PRICE_FORMAT_KEYS.has(key);

    activeEditSlot = idx;

    let targetSpot = hotspotEl || null;
    const stage = document.getElementById('gsPreviewStage');
    if (!targetSpot && stage && typeof stage.querySelector === 'function') {
      targetSpot = stage.querySelector(`.gs-inline-hotspot[data-slot-index="${idx}"][data-slot-key="${key}"]`);
    }

    if (!targetSpot) {
      activeInlineEdit = { slotIdx: idx, key, prevValue, autoClear, userEdited: false, inputEl: null, hotspotEl: null };
      return;
    }

    const isMultiline = targetSpot.dataset && targetSpot.dataset.multiline === '1';
    const fontCls = targetSpot.dataset && targetSpot.dataset.font ? ` font-${targetSpot.dataset.font}` : '';
    const fsMm = targetSpot.dataset && targetSpot.dataset.fsMm ? `${targetSpot.dataset.fsMm}mm` : '4.5mm';

    const inputEl = document.createElement(isMultiline ? 'textarea' : 'input');
    if (!isMultiline) inputEl.type = 'text';
    inputEl.className = (isMultiline ? 'gs-inline-editor-textarea' : 'gs-inline-editor-input') + fontCls;
    inputEl.setAttribute('autocomplete', 'off');
    inputEl.style.fontSize = fsMm;

    if (autoClear) {
      inputEl.value = '';
      inputEl.placeholder = prevValue || 'Nhập giá...';
    } else {
      inputEl.value = prevValue;
      inputEl.placeholder = 'Nhập nội dung...';
    }

    targetSpot.innerHTML = '';
    targetSpot.appendChild(inputEl);
    if (targetSpot.classList) targetSpot.classList.add('is-active-inline');

    const slotWrap = typeof targetSpot.closest === 'function' ? targetSpot.closest('.gs-sticker-slot') : null;
    if (slotWrap && slotWrap.classList) slotWrap.classList.add('is-editing-slot');

    const edState = {
      slotIdx: idx,
      key,
      prevValue,
      autoClear,
      userEdited: false,
      inputEl,
      hotspotEl: targetSpot
    };
    activeInlineEdit = edState;

    inputEl.addEventListener('input', () => {
      if (activeInlineEdit !== edState) return;
      edState.userEdited = true;
      let val = inputEl.value;
      if (GS_PRICE_FORMAT_KEYS.has(key)) {
        const formatted = formatPriceWithDots(val);
        if (formatted !== val) {
          const prevPos = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : val.length;
          inputEl.value = formatted;
          if (typeof inputEl.setSelectionRange === 'function') {
            const nextPos = computeCaretAfterDotFormat(val, formatted, prevPos);
            try {
              inputEl.setSelectionRange(nextPos, nextPos);
            } catch (err) { }
          }
        }
        val = formatted;
      }
      setSlotFieldValue(idx, key, val);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (activeInlineEdit !== edState) return;
      if (e.key === 'Backspace' || e.key === 'Delete') {
        edState.userEdited = true;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        edState.userEdited = false;
        if (edState.autoClear) inputEl.value = '';
        commitInlineFieldEditor(true);
      } else if (e.key === 'Enter' && !isMultiline) {
        e.preventDefault();
        commitInlineFieldEditor(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const spots = getInlineHotspotsForVariant(getActiveVariant());
        const curPos = spots.findIndex(s => s.key === key);
        const dir = e.shiftKey ? -1 : 1;
        const nextPos = curPos >= 0 ? (curPos + dir + spots.length) % spots.length : 0;
        const nextKey = spots[nextPos] ? spots[nextPos].key : null;
        commitInlineFieldEditor(true);
        if (nextKey) {
          openInlineFieldEditor(idx, nextKey, null);
        }
      }
    });

    inputEl.addEventListener('blur', () => {
      if (activeInlineEdit === edState) {
        commitInlineFieldEditor(true);
      }
    });

    if (typeof inputEl.focus === 'function') inputEl.focus();
    if (!autoClear && typeof inputEl.select === 'function') {
      try {
        inputEl.select();
      } catch (err) { }
    }
  }

  function openSlotEditor(slotIdx) {
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const idx = clampInt(slotIdx, 0, Math.max(0, perPage - 1), 0);
    const spots = getInlineHotspotsForVariant(v);
    if (spots.length > 0) {
      openInlineFieldEditor(idx, spots[0].key, null);
    } else {
      activeEditSlot = idx;
    }
  }

  function closeSlotEditor() {
    commitInlineFieldEditor(true);
    activeEditSlot = null;
  }

  function setSlotFieldValue(slotIdx, key, rawVal) {
    if (!GS_CONTENT_KEYS.includes(key)) return;
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const idx = clampInt(slotIdx, 0, Math.max(0, perPage - 1), 0);
    lastEditedSlotIdx = idx;
    const val = GS_PRICE_FORMAT_KEYS.has(key) ? formatPriceWithDots(rawVal) : String(rawVal == null ? '' : rawVal);

    if (perPage <= 1) {
      gsState[key] = val;
    } else {
      if (!gsState.slotOverrides || typeof gsState.slotOverrides !== 'object') {
        gsState.slotOverrides = {};
      }
      const sk = String(idx);
      const cur = Object.assign({}, gsState.slotOverrides[sk] || {});
      if (val === (gsState[key] || '')) {
        delete cur[key];
      } else {
        cur[key] = val;
      }
      if (Object.keys(cur).length === 0) {
        delete gsState.slotOverrides[sk];
      } else {
        gsState.slotOverrides[sk] = cur;
      }
    }
    if (key === 'oldPriceText' || key === 'priceText') {
      syncAutoPhonePctForSlot(idx);
    }
    syncSlotEditorActiveControls();
    scheduleGsRender();
  }

  function setSlotFields(slotIdx, patch) {
    if (!patch || typeof patch !== 'object') return;
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const idx = clampInt(slotIdx, 0, Math.max(0, perPage - 1), 0);
    lastEditedSlotIdx = idx;
    Object.keys(patch).forEach(k => {
      if (!GS_CONTENT_KEYS.includes(k)) return;
      const val = GS_PRICE_FORMAT_KEYS.has(k) ? formatPriceWithDots(patch[k]) : String(patch[k] == null ? '' : patch[k]);
      if (perPage <= 1) {
        gsState[k] = val;
      } else {
        if (!gsState.slotOverrides || typeof gsState.slotOverrides !== 'object') {
          gsState.slotOverrides = {};
        }
        const sk = String(idx);
        const cur = Object.assign({}, gsState.slotOverrides[sk] || {});
        if (val === (gsState[k] || '')) delete cur[k];
        else cur[k] = val;
        if (Object.keys(cur).length === 0) delete gsState.slotOverrides[sk];
        else gsState.slotOverrides[sk] = cur;
      }
    });
    if (('oldPriceText' in patch || 'priceText' in patch) && !('phonePct' in patch)) {
      syncAutoPhonePctForSlot(idx);
    }
    saveGsState();
    syncSlotEditorActiveControls();
    renderGiaSocTab();
  }

  function resetSlotOverride(slotIdx) {
    if (gsState.slotOverrides && typeof gsState.slotOverrides === 'object') {
      delete gsState.slotOverrides[String(slotIdx)];
    }
    saveGsState();
    renderSlotEditorPanel();
    renderGiaSocTab();
  }

  function resetAllSlotOverrides() {
    gsState.slotOverrides = {};
    saveGsState();
    renderSlotEditorPanel();
    renderGiaSocTab();
  }

  function applyCurrentSlotToAll(slotIdx) {
    const targetIdx = typeof slotIdx === 'number' ? slotIdx : (activeEditSlot !== null ? activeEditSlot : lastEditedSlotIdx);
    const eff = getEffectiveSlotState(targetIdx);
    GS_CONTENT_KEYS.forEach(k => {
      if (typeof eff[k] === 'string') gsState[k] = eff[k];
    });
    gsState.slotOverrides = {};
    saveGsState();
    renderSlotEditorPanel();
    renderGiaSocTab();
  }

  function updateGsSummaryStats() {
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const pageCount = clampInt(gsState.pageCount, 1, 50, 1);
    const total = perPage * pageCount;
    const dims = getGsActiveSlotDims();
    const pageDims = getGsPageDims();
    const sizeMm = getGsActiveSizeMm();
    const spec = getGsLayoutSpec();

    const setTxt = (id, t) => {
      const el = document.getElementById(id);
      if (el) el.textContent = t;
    };

    setTxt('gsLayoutGroupTitle', pageDims.isLandscape ? 'Bố cục trang A4 ngang (297 × 210 mm)' : 'Bố cục trang A4 đứng (210 × 297 mm)');
    setTxt('gsStatPerPage', `${perPage} cái`);
    setTxt('gsStatPages', `${pageCount} trang`);
    setTxt('gsStatTotal', `${total} cái`);
    setTxt('gsSizeValueBadge', `${dims.wMm} × ${dims.hMm} mm`);
    setTxt('gsPriceScaleBadge', `${gsState.priceScale}%`);

    const modeLbl = gsState.bgMode === 'yellow' ? 'Nền vàng nổi bật' : 'Trắng đen (nền trong suốt)';
    const dimTagText = isCalligDiamondVariant(v)
      ? `"${getCleanCalligLines(gsState).join(' ') || 'Xuân'}"`
      : (isBadgeVariant(v) ? `${gsState.badgeName || ''} • ${gsState.badgeDept || ''}` : (gsState.priceText || ''));
    setTxt('gsPreviewDimBadge', `${v.crumbTitle} • ${dimTagText} • ${modeLbl} • ${perPage} cái/A4 (${dims.wMm}×${dims.hMm} mm)`);

    const slider = document.getElementById('gsRangeSizeMm');
    if (slider && !isRectVariant(v)) {
      slider.min = String(spec.minMm);
      slider.max = String(spec.maxMm);
      slider.value = String(sizeMm);
    }
    if (!isRectVariant(v)) {
      setTxt('gsRangeMinLabel', `${spec.minMm} mm`);
      setTxt('gsRangeMaxLabel', `${spec.maxMm} mm (tối đa)`);
    }

    const syncVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = val;
    };
    syncVal('gsInputHeading', gsState.heading);
    syncVal('gsInputProduct', gsState.productName);
    syncVal('gsInputOldPrice', gsState.oldPriceText || '');
    syncVal('gsInputPrice', gsState.priceText);
    syncVal('gsInputEventTitle', gsState.eventTitle || '');
    syncVal('gsInputDateBanner', gsState.dateBanner || '');
    syncVal('gsInputCategory', gsState.categoryName || '');
    syncVal('gsInputPromoLabel', gsState.promoLabel || '');
    syncVal('gsInputFootnote', gsState.footnote || '');
    syncVal('gsInputCircleLine1', gsState.circleLine1 || '');
    syncVal('gsInputCircleLine2', gsState.circleLine2 || '');
    syncVal('gsInputCircleLine3', gsState.circleLine3 || '');
    syncVal('gsInputCircleSub', gsState.circleSub || '');
    syncVal('gsInputCircleFoot1', gsState.circleFoot1 || '');
    syncVal('gsInputCircleFoot2', gsState.circleFoot2 || '');
    syncVal('gsInputLaptopTopTitle', gsState.laptopTopTitle || '');
    syncVal('gsInputLaptopTopPrice', gsState.laptopTopPrice || '');
    syncVal('gsInputLaptopBotTitle', gsState.laptopBotTitle || '');
    syncVal('gsInputKmBox1', gsState.kmBox1 || '');
    syncVal('gsInputKmBox2', gsState.kmBox2 || '');
    syncVal('gsInputKmBox3', gsState.kmBox3 || '');
    syncVal('gsInputKmBox4', gsState.kmBox4 || '');
    syncVal('gsInputBadgeName', gsState.badgeName || '');
    syncVal('gsInputBadgeDept', gsState.badgeDept || '');
    syncVal('gsInputPhonePct', gsState.phonePct || '');
    syncVal('gsInputCalligText', gsState.calligText || '');
    syncVal('gsInputTimeLabel', gsState.timeLabel);
    syncVal('gsInputTimeValue', gsState.timeValue);
    syncVal('gsInputPageCount', String(pageCount));

    const calligUsingOrig = isUsingOriginalCalligArtwork(gsState, v);
    const calligFontSel = document.getElementById('gsSelectCalligFont');
    if (calligFontSel) calligFontSel.value = GS_CALLIG_FONTS[gsState.calligFont] ? gsState.calligFont : 'original';
    const calligTitleChk = document.getElementById('gsChkCalligTitleCase');
    if (calligTitleChk) calligTitleChk.checked = gsState.calligTitleCase !== false;
    const calligScaleVal = clampInt(gsState.calligScale, 55, 135, 135);
    setTxt('gsCalligScaleBadge', calligUsingOrig ? 'Ảnh gốc' : `${calligScaleVal}%`);
    const calligSlider = document.getElementById('gsRangeCalligScale');
    if (calligSlider) {
      calligSlider.value = String(calligScaleVal);
      calligSlider.disabled = calligUsingOrig;
    }
    const calligScaleWrap = document.getElementById('gsCalligScaleFieldWrap');
    if (calligScaleWrap && calligScaleWrap.classList) {
      calligScaleWrap.classList.toggle('is-disabled-scale', calligUsingOrig);
    }
    const activeCalligJoined = getCleanCalligLines(gsState).join('\n');
    document.querySelectorAll('.gs-callig-word-preset').forEach(btn => {
      const presetWord = (btn.dataset && btn.dataset.word ? btn.dataset.word : '').trim();
      if (btn.classList) btn.classList.toggle('active', activeCalligJoined === presetWord);
    });

    const priceSlider = document.getElementById('gsRangePriceScale');
    if (priceSlider) priceSlider.value = String(gsState.priceScale);

    const chkBrand = document.getElementById('gsChkShowBrandBar');
    if (chkBrand) chkBrand.checked = !!gsState.showBrandBar;

    const chkTime = document.getElementById('gsChkShowTime');
    if (chkTime) chkTime.checked = !!gsState.showTime;

    const timeFieldsWrap = document.getElementById('gsTimeFieldsWrap');
    if (timeFieldsWrap) timeFieldsWrap.classList.toggle('is-hidden-group', isRectVariant(v) || isCircleVariant(v) || !gsState.showTime);

    const chkCut = document.getElementById('gsChkCutGuides');
    if (chkCut) chkCut.checked = !!gsState.showCutGuides;

    const normHeading = (gsState.heading || '').trim().toUpperCase();
    document.querySelectorAll('.gs-heading-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.heading || '').toUpperCase() === normHeading);
    });
    const normPrice = (gsState.priceText || '').trim().toUpperCase();
    document.querySelectorAll('.gs-price-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.price || '').toUpperCase() === normPrice);
    });
    const normLaptopTopPrice = (gsState.laptopTopPrice || '').trim().toUpperCase();
    document.querySelectorAll('.gs-laptop-top-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.price || '').toUpperCase() === normLaptopTopPrice);
    });
    const normBadgeDept = (gsState.badgeDept || '').trim().toUpperCase();
    document.querySelectorAll('.gs-badge-dept-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.dept || '').toUpperCase() === normBadgeDept);
    });
    const normCategory = (gsState.categoryName || '').trim().toUpperCase();
    document.querySelectorAll('.gs-category-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.category || '').toUpperCase() === normCategory);
    });
    const normPhonePct = (gsState.phonePct || '').trim().toUpperCase();
    document.querySelectorAll('.gs-phone-pct-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.pct || '').toUpperCase() === normPhonePct);
    });
    document.querySelectorAll('.gs-page-preset').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.pages, 10) === pageCount);
    });

    const btnBw = document.getElementById('gsBtnModeBw');
    const btnYellow = document.getElementById('gsBtnModeYellow');
    if (btnBw) btnBw.classList.toggle('active', gsState.bgMode === 'bw');
    if (btnYellow) btnYellow.classList.toggle('active', gsState.bgMode === 'yellow');

    document.querySelectorAll('.gs-mini-oct').forEach(el => {
      el.classList.toggle('is-yellow', gsState.bgMode === 'yellow');
    });

    [1, 2, 4, 6].forEach(n => {
      const b = document.getElementById(`gsBtnLayout${n}`);
      if (b) b.classList.toggle('active', perPage === n);
    });

    const btnViewA4 = document.getElementById('gsBtnViewA4');
    const btnViewSingle = document.getElementById('gsBtnViewSingle');
    if (btnViewA4) btnViewA4.classList.toggle('active', gsState.viewMode === 'a4');
    if (btnViewSingle) btnViewSingle.classList.toggle('active', gsState.viewMode === 'single');

    setTxt('gsBtnPrintText', 'IN NGAY');
    setTxt('gsBtnDownloadPngText', gsState.bgMode === 'yellow' ? 'Tải PNG Nền Vàng' : 'Tải PNG Trong Suốt');
    updateSlotHintBar();
    syncSlotEditorActiveControls();
  }

  function applyGsPreviewScale() {
    const stage = document.getElementById('gsPreviewStage');
    const scaleWrap = stage ? stage.querySelector('.gs-a4-scale-wrap') : null;
    const pageEl = scaleWrap ? scaleWrap.querySelector('.gs-a4-page') : null;
    if (!stage || !scaleWrap || !pageEl) return;

    const v = getActiveVariant();
    const pageDims = getGsPageDims();
    const availW = Math.max(260, stage.clientWidth - 40);
    const maxH = v.directOnly
      ? Math.min(860, Math.max(580, window.innerHeight - 170))
      : Math.min(760, Math.max(520, window.innerHeight - 240));
    const scale = Math.min(1, availW / pageDims.wPx, maxH / pageDims.hPx);

    pageEl.style.transformOrigin = 'top center';
    pageEl.style.transform = `scale(${scale.toFixed(4)})`;
    scaleWrap.style.height = `${Math.ceil(pageDims.hPx * scale)}px`;
  }

  function renderGsPreviewWithSrc(imgOrUrls) {
    const stage = document.getElementById('gsPreviewStage');
    if (!stage) return;

    if (gsState.viewMode === 'single') {
      const singleSrc = Array.isArray(imgOrUrls) ? (imgOrUrls[activeEditSlot || 0] || imgOrUrls[0] || '') : imgOrUrls;
      const v = getActiveVariant();
      const frameCls = gsState.bgMode === 'bw' ? 'gs-single-frame is-transparent-grid' : 'gs-single-frame';
      const dims = getGsActiveSlotDims();
      const cap = gsState.bgMode === 'bw'
        ? `${v.crumbTitle} • Trắng Đen nền trong suốt • ${dims.wMm} × ${dims.hMm} mm`
        : `${v.crumbTitle} • Nền Vàng nổi bật • ${dims.wMm} × ${dims.hMm} mm`;

      const cutSvg = gsState.showCutGuides
        ? (isRectVariant(v) ? buildGsCutRectSvg(dims.wMm, dims.hMm) : (isCircleVariant(v) ? buildGsCutCircleSvg(dims.wMm) : buildGsCutOctSvg(dims.wMm)))
        : '';
      stage.innerHTML = `
        <div class="gs-single-stage">
          <div class="${frameCls}">
            <div class="gs-single-inner">
              <img class="gs-oct-img" src="${escapeHtml(singleSrc)}" alt="${escapeHtml(v.crumbTitle)}">
              ${cutSvg}
            </div>
          </div>
          <div class="gs-single-caption">${escapeHtml(cap)}</div>
        </div>
      `;
      return;
    }

    // Nếu cấu trúc trang A4 không đổi, cập nhật trực tiếp src ảnh tại chỗ để KHÔNG mất con trỏ khi đang gõ trên sticker
    const v = getActiveVariant();
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const pageDims = getGsPageDims();
    const existingPage = typeof stage.querySelector === 'function' ? stage.querySelector('.gs-a4-page') : null;
    if (
      existingPage &&
      existingPage.classList &&
      existingPage.classList.contains(`layout-${perPage}`) &&
      existingPage.classList.contains('is-page-landscape') === pageDims.isLandscape &&
      existingPage.dataset &&
      existingPage.dataset.variant === v.id &&
      existingPage.dataset.cut === (gsState.showCutGuides ? '1' : '0') &&
      existingPage.dataset.showtime === (gsState.showTime ? '1' : '0') &&
      typeof existingPage.querySelectorAll === 'function'
    ) {
      const slotEls = existingPage.querySelectorAll('.gs-sticker-slot[data-slot-index]');
      if (slotEls.length === perPage) {
        slotEls.forEach((slotEl, i) => {
          const src = Array.isArray(imgOrUrls) ? (imgOrUrls[i] || imgOrUrls[0] || '') : imgOrUrls;
          const img = typeof slotEl.querySelector === 'function' ? slotEl.querySelector('img.gs-oct-img') : null;
          if (img && img.src !== src) img.src = src;
          const hasOv = hasSlotOverride(i);
          if (slotEl.classList) {
            slotEl.classList.toggle('has-slot-override', hasOv);
            slotEl.classList.toggle('is-editing-slot', activeEditSlot === i);
          }
          const overlay = typeof slotEl.querySelector === 'function' ? slotEl.querySelector('.gs-inline-overlay') : null;
          if (overlay && typeof overlay.querySelector === 'function') {
            let rbtn = overlay.querySelector('.gs-slot-reset-dot');
            if (hasOv && !rbtn) {
              rbtn = document.createElement('button');
              rbtn.type = 'button';
              rbtn.className = 'gs-slot-reset-dot';
              rbtn.dataset.resetSlot = String(i);
              rbtn.title = `Đặt lại Ô #${i + 1} về mẫu chung`;
              rbtn.textContent = '↺';
              overlay.appendChild(rbtn);
            } else if (!hasOv && rbtn && rbtn.parentNode) {
              rbtn.parentNode.removeChild(rbtn);
            }
          }
        });
        applyGsPreviewScale();
        return;
      }
    }

    stage.innerHTML = `
      <div class="gs-a4-scale-wrap">
        ${buildGsA4PageHtml(imgOrUrls, true)}
      </div>
    `;
    applyGsPreviewScale();
  }

  function renderGiaSocTab() {
    updateGsSummaryStats();
    const mySeq = ++gsRenderSeq;
    const dims = getGsActiveSlotDims();
    const wantRot = gsState.viewMode !== 'single' && dims.rotate90;
    resolveSlotImagesForPage(wantRot)
      .then(urls => {
        if (mySeq !== gsRenderSeq) return;
        renderGsPreviewWithSrc(urls);
      })
      .catch(() => {
        if (mySeq !== gsRenderSeq) return;
        const v = getActiveVariant();
        renderGsPreviewWithSrc(v.artUrl || GS_FRAME_URL);
      });
  }

  // --------------------------------------------------------------------------
  // 5. DIRECT A4 PORTRAIT PRINT, HIGH-DPI PDF EXPORT & PNG DOWNLOAD
  // --------------------------------------------------------------------------

  async function printGiaSocA4() {
    const v = getActiveVariant();
    const dims = getGsActiveSlotDims();
    let imgUrls = [v.artUrl || GS_FRAME_URL];
    try {
      imgUrls = await resolveSlotImagesForPage(dims.rotate90);
    } catch (e) { }

    const pageCount = clampInt(gsState.pageCount, 1, 50, 1);
    const perPage = normalizePerPageForVariant(gsState.perPage, v);
    const pageDims = getGsPageDims();
    const pageOrient = pageDims.isLandscape ? 'landscape' : 'portrait';
    const orientTitle = pageDims.isLandscape ? 'A4 ngang' : 'A4 đứng';
    let pagesHtml = '';
    for (let p = 0; p < pageCount; p++) {
      pagesHtml += buildGsA4PageHtml(imgUrls, false);
    }

    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>In ${escapeHtml(v.crumbTitle)} ${orientTitle} (${perPage} cái/trang × ${pageCount} trang)</title>
  <link rel="stylesheet" href="sticker-giasoc.css?v=20261223_v80">
  <style>
    @page { size: A4 ${pageOrient}; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: auto;
      background: transparent;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .gs-a4-page {
      width: ${pageDims.wMm}mm;
      height: min(${(pageDims.hMm - 1).toFixed(1)}mm, 99.6vh);
      max-width: 100%;
      max-height: 99.6vh;
      margin: 0 auto;
      background: transparent !important;
      box-shadow: none !important;
      transform: none !important;
      overflow: hidden !important;
    }
    .gs-a4-page + .gs-a4-page {
      page-break-before: always;
      break-before: page;
    }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      }, 220);
    };
  }

  async function exportGiaSocPdf() {
    if (gsExportingPdf) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF ? window.jspdf.jsPDF : null;
    if (!jspdfLib) {
      if (typeof showToast === 'function') showToast('Không tìm thấy thư viện jsPDF!', 'error');
      return;
    }

    const btnPdf = document.getElementById('gsBtnExportPdf');
    gsExportingPdf = true;
    if (btnPdf) btnPdf.disabled = true;

    try {
      const v = getActiveVariant();
      const dims = getGsActiveSlotDims();
      const pageDims = getGsPageDims();
      const pdfOrient = pageDims.isLandscape ? 'landscape' : 'portrait';
      const imgUrls = await resolveSlotImagesForPage(dims.rotate90);
      const doc = new jspdfLib({
        orientation: pdfOrient,
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const perPage = normalizePerPageForVariant(gsState.perPage, v);
      const spec = getGsLayoutSpec();
      const slotW = dims.wMm;
      const slotH = dims.hMm;
      const pageCount = clampInt(gsState.pageCount, 1, 50, 1);

      const gridW = spec.cols * slotW + (spec.cols - 1) * spec.colGapMm;
      const gridH = spec.rows * slotH + (spec.rows - 1) * spec.rowGapMm;
      const startX = (pageDims.wMm - gridW) / 2;
      const startY = typeof spec.topMarginMm === 'number' ? spec.topMarginMm : (pageDims.hMm - gridH) / 2;
      const baseAlias = `${v.id}_${gsState.bgMode}_${buildGsFileSlug()}`;

      for (let p = 0; p < pageCount; p++) {
        if (p > 0) doc.addPage('a4', pdfOrient);
        for (let r = 0; r < spec.rows; r++) {
          for (let c = 0; c < spec.cols; c++) {
            const slotIdx = r * spec.cols + c;
            const slotDataUrl = imgUrls[slotIdx] || imgUrls[0];
            const slotAlias = hasSlotOverride(slotIdx) ? `${baseAlias}_s${slotIdx}` : baseAlias;
            const xMm = startX + c * (slotW + spec.colGapMm);
            const yMm = startY + r * (slotH + spec.rowGapMm);
            doc.addImage(slotDataUrl, 'PNG', xMm, yMm, slotW, slotH, slotAlias, 'FAST');

            if (gsState.showCutGuides) {
              doc.setDrawColor(100, 116, 139);
              doc.setLineWidth(0.3);
              if (typeof doc.setLineDashPattern === 'function') {
                doc.setLineDashPattern([2.5, 2], 0);
              }
              if (isDecorDiamondVariant(v)) {
                const cx = xMm + slotW / 2;
                const cy = yMm + slotH / 2;
                const cutHalf = slotW * 0.491515 + 2 * Math.SQRT2;
                doc.line(cx, cy - cutHalf, cx + cutHalf, cy);
                doc.line(cx + cutHalf, cy, cx, cy + cutHalf);
                doc.line(cx, cy + cutHalf, cx - cutHalf, cy);
                doc.line(cx - cutHalf, cy, cx, cy - cutHalf);
              } else if (isCircleVariant(v) || isDecorCircleVariant(v)) {
                const cx = xMm + slotW / 2;
                const cy = yMm + slotH / 2;
                const rad = slotW * 0.49 + 2;
                if (typeof doc.circle === 'function') {
                  doc.circle(cx, cy, rad, 'S');
                } else {
                  const segs = 36;
                  for (let k = 0; k < segs; k++) {
                    const a1 = (k / segs) * Math.PI * 2;
                    const a2 = ((k + 1) / segs) * Math.PI * 2;
                    doc.line(cx + rad * Math.cos(a1), cy + rad * Math.sin(a1), cx + rad * Math.cos(a2), cy + rad * Math.sin(a2));
                  }
                }
              } else if (isRectVariant(v)) {
                const rx1 = xMm - 2;
                const ry1 = yMm - 2;
                const rx2 = xMm + slotW + 2;
                const ry2 = yMm + slotH + 2;
                doc.line(rx1, ry1, rx2, ry1);
                doc.line(rx2, ry1, rx2, ry2);
                doc.line(rx2, ry2, rx1, ry2);
                doc.line(rx1, ry2, rx1, ry1);
              } else {
                const cx = xMm + slotW / 2;
                const cy = yMm + slotH / 2;
                const rad = slotW * 0.49 + 2 / Math.cos(Math.PI / 8);
                const pts = [];
                for (let k = 0; k < 8; k++) {
                  const a = -Math.PI / 2 + k * (Math.PI / 4);
                  pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
                }
                for (let k = 0; k < 8; k++) {
                  const nxt = pts[(k + 1) % 8];
                  doc.line(pts[k][0], pts[k][1], nxt[0], nxt[1]);
                }
              }
            }
          }
        }
      }

      const modeTag = gsState.bgMode === 'yellow' ? 'NenVang' : 'TrangDen';
      const fileName = `Sticker_${v.filePrefix}_${buildGsFileSlug()}_${modeTag}_A4_${perPage}cai_${pageCount}trang.pdf`;
      doc.save(fileName);

      if (typeof showToast === 'function') {
        showToast(`✅ Đã xuất file PDF ${v.crumbTitle} (${perPage} cái/trang × ${pageCount} trang)!`, 'success');
      }
    } catch (err) {
      console.error('Lỗi xuất PDF Sticker:', err);
      if (typeof showToast === 'function') {
        showToast('Lỗi khi xuất PDF: ' + (err && err.message ? err.message : err), 'error');
      }
    } finally {
      gsExportingPdf = false;
      if (btnPdf) btnPdf.disabled = false;
    }
  }

  async function downloadGiaSocPng() {
    const v = getActiveVariant();
    const modeTag = gsState.bgMode === 'yellow' ? 'NenVang' : 'TrangDen_TrongSuot';
    const dimTag = isBadgeVariant(v)
      ? `${GS_BADGE_W}x${GS_BADGE_H}`
      : (isCard7x10Variant(v)
        ? `${GS_CARD7X10_W}x${GS_CARD7X10_H}`
        : (isRectPortraitVariant(v)
          ? `${GS_RECT_PORTRAIT_W}x${GS_RECT_PORTRAIT_H}`
          : (isRectLandscapeVariant(v) ? `${GS_RECT_LANDSCAPE_W}x${GS_RECT_LANDSCAPE_H}` : `${GS_CANVAS_SIZE}x${GS_CANVAS_SIZE}`)));
    const fileName = `Sticker_${v.filePrefix}_${buildGsFileSlug()}_${modeTag}_${dimTag}.png`;
    try {
      const dataUrl = await ensureGiaSocDataUrl(false);
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
      if (typeof showToast === 'function') {
        showToast(`💾 Đã tải ảnh ${v.crumbTitle} độ phân giải ${dimTag}!`, 'success');
      }
    } catch (err) {
      const link = document.createElement('a');
      link.download = fileName;
      link.href = v.artUrl || GS_FRAME_URL;
      link.click();
    }
  }

  // --------------------------------------------------------------------------
  // 6. EVENT BINDINGS & HEADER CLEANUP ON STICKER TAB
  // --------------------------------------------------------------------------

  function scheduleGsRender() {
    saveGsState();
    updateGsSummaryStats();
    if (gsTextDebounce) clearTimeout(gsTextDebounce);
    gsTextDebounce = setTimeout(renderGiaSocTab, 60);
  }

  function bindGsEvents() {
    const bindText = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', (e) => {
        gsState[key] = e.target.value;
        clearSlotOverrideKey(key);
        scheduleGsRender();
      });
    };

    const bindPriceText = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      // Khi click chuột / focus vào ô giá gốc hoặc giá giảm -> tự động xoá trống để nhập nhanh
      el.addEventListener('focus', () => {
        if (!el.dataset) el.dataset = {};
        el.dataset.prevValue = el.value;
        el.dataset.prevPlaceholder = el.placeholder || '';
        el.dataset.userEdited = '0';
        if (el.value) {
          el.placeholder = el.value;
          el.value = '';
        }
      });
      el.addEventListener('keydown', (e) => {
        if (e && (e.key === 'Backspace' || e.key === 'Delete')) {
          if (el.dataset) el.dataset.userEdited = '1';
        }
      });
      el.addEventListener('blur', () => {
        if (el.dataset && el.dataset.userEdited !== '1' && el.value === '' && el.dataset.prevValue) {
          el.value = el.dataset.prevValue;
        }
        if (el.dataset && typeof el.dataset.prevPlaceholder === 'string') {
          el.placeholder = el.dataset.prevPlaceholder;
        }
      });
      el.addEventListener('input', (e) => {
        if (el.dataset) el.dataset.userEdited = '1';
        const raw = e && e.target ? e.target.value : el.value;
        const formatted = formatPriceWithDots(raw);
        if (formatted !== raw) {
          const prevPos = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
          el.value = formatted;
          if (typeof el.setSelectionRange === 'function') {
            const nextPos = computeCaretAfterDotFormat(raw, formatted, prevPos);
            try {
              el.setSelectionRange(nextPos, nextPos);
            } catch (err) { }
          }
        }
        gsState[key] = formatted;
        clearSlotOverrideKey(key);
        if (key === 'oldPriceText' || key === 'priceText') {
          syncAutoPhonePctForMaster();
        }
        scheduleGsRender();
      });
    };

    bindText('gsInputHeading', 'heading');
    bindText('gsInputProduct', 'productName');
    bindPriceText('gsInputOldPrice', 'oldPriceText');
    bindPriceText('gsInputPrice', 'priceText');
    bindText('gsInputEventTitle', 'eventTitle');
    bindText('gsInputDateBanner', 'dateBanner');
    bindText('gsInputCategory', 'categoryName');
    bindText('gsInputPromoLabel', 'promoLabel');
    bindText('gsInputFootnote', 'footnote');
    bindText('gsInputCircleLine1', 'circleLine1');
    bindText('gsInputCircleLine2', 'circleLine2');
    bindText('gsInputCircleLine3', 'circleLine3');
    bindText('gsInputCircleSub', 'circleSub');
    bindText('gsInputCircleFoot1', 'circleFoot1');
    bindText('gsInputCircleFoot2', 'circleFoot2');
    bindText('gsInputLaptopTopTitle', 'laptopTopTitle');
    bindPriceText('gsInputLaptopTopPrice', 'laptopTopPrice');
    bindText('gsInputLaptopBotTitle', 'laptopBotTitle');
    bindText('gsInputKmBox1', 'kmBox1');
    bindText('gsInputKmBox2', 'kmBox2');
    bindText('gsInputKmBox3', 'kmBox3');
    bindText('gsInputKmBox4', 'kmBox4');
    bindText('gsInputBadgeName', 'badgeName');
    bindText('gsInputBadgeDept', 'badgeDept');
    bindText('gsInputPhonePct', 'phonePct');
    bindText('gsInputCalligText', 'calligText');
    bindText('gsInputTimeLabel', 'timeLabel');
    bindText('gsInputTimeValue', 'timeValue');

    const calligWordPresetsWrap = document.getElementById('gsCalligWordPresetsWrap');
    if (calligWordPresetsWrap) {
      calligWordPresetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-callig-word-preset') : null;
        if (!btn) return;
        const word = (btn.dataset && btn.dataset.word) ? btn.dataset.word : 'Xuân';
        gsState.calligText = word;
        clearSlotOverrideKey('calligText');
        const inp = document.getElementById('gsInputCalligText');
        if (inp) inp.value = word;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const calligFontSel = document.getElementById('gsSelectCalligFont');
    if (calligFontSel) {
      calligFontSel.addEventListener('change', (e) => {
        const val = e && e.target ? e.target.value : calligFontSel.value;
        gsState.calligFont = GS_CALLIG_FONTS[val] ? val : 'original';
        saveGsState();
        renderGiaSocTab();
      });
    }

    const calligTitleChk = document.getElementById('gsChkCalligTitleCase');
    if (calligTitleChk) {
      calligTitleChk.addEventListener('change', (e) => {
        gsState.calligTitleCase = !!(e && e.target ? e.target.checked : calligTitleChk.checked);
        saveGsState();
        renderGiaSocTab();
      });
    }

    const calligScaleSlider = document.getElementById('gsRangeCalligScale');
    if (calligScaleSlider) {
      calligScaleSlider.addEventListener('input', (e) => {
        gsState.calligScale = clampInt(e && e.target ? e.target.value : calligScaleSlider.value, 55, 135, 135);
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnResetCalligScale = document.getElementById('gsBtnResetCalligScale');
    if (btnResetCalligScale) {
      btnResetCalligScale.addEventListener('click', () => {
        gsState.calligScale = 135;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const categoryPresetsWrap = document.getElementById('gsCategoryPresetsWrap');
    if (categoryPresetsWrap) {
      categoryPresetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-category-preset') : null;
        if (!btn) return;
        gsState.categoryName = btn.dataset.category || 'ĐIỆN THOẠI';
        clearSlotOverrideKey('categoryName');
        const inp = document.getElementById('gsInputCategory');
        if (inp) inp.value = gsState.categoryName;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const phonePctPresetsWrap = document.getElementById('gsPhonePctPresetsWrap');
    if (phonePctPresetsWrap) {
      phonePctPresetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-phone-pct-preset') : null;
        if (!btn) return;
        gsState.phonePct = btn.dataset.pct || '-00 %';
        clearSlotOverrideKey('phonePct');
        const inp = document.getElementById('gsInputPhonePct');
        if (inp) inp.value = gsState.phonePct;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const badgeDeptPresetsWrap = document.getElementById('gsBadgeDeptPresetsWrap');
    if (badgeDeptPresetsWrap) {
      badgeDeptPresetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-badge-dept-preset') : null;
        if (!btn) return;
        gsState.badgeDept = btn.dataset.dept || 'BỘ PHẬN';
        clearSlotOverrideKey('badgeDept');
        const inp = document.getElementById('gsInputBadgeDept');
        if (inp) inp.value = gsState.badgeDept;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const laptopTopPresetsWrap = document.getElementById('gsLaptopTopPresetsWrap');
    if (laptopTopPresetsWrap) {
      laptopTopPresetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-laptop-top-preset') : null;
        if (!btn) return;
        gsState.laptopTopPrice = formatPriceWithDots(btn.dataset.price || '300 K');
        clearSlotOverrideKey('laptopTopPrice');
        const inp = document.getElementById('gsInputLaptopTopPrice');
        if (inp) inp.value = gsState.laptopTopPrice;
        saveGsState();
        renderGiaSocTab();
      });
    }

    // Event delegation cho nút gợi ý tiêu đề (thay đổi linh hoạt giữa nhóm Bát Giác và nhóm Sale Sập Sàn)
    const headPresetsWrap = document.getElementById('gsHeadingPresetsWrap');
    if (headPresetsWrap) {
      headPresetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-heading-preset') : null;
        if (!btn) return;
        gsState.heading = btn.dataset.heading || getActiveVariant().defaultHeading || 'GIÁ SỐC';
        clearSlotOverrideKey('heading');
        const inp = document.getElementById('gsInputHeading');
        if (inp) inp.value = gsState.heading;
        saveGsState();
        renderGiaSocTab();
      });
    } else {
      document.querySelectorAll('.gs-heading-preset').forEach(btn => {
        btn.addEventListener('click', () => {
          gsState.heading = btn.dataset.heading || 'GIÁ SỐC';
          clearSlotOverrideKey('heading');
          const inp = document.getElementById('gsInputHeading');
          if (inp) inp.value = gsState.heading;
          saveGsState();
          renderGiaSocTab();
        });
      });
    }

    // Event delegation cho các nút gợi ý giá thay đổi linh hoạt theo từng mẫu
    const presetsWrap = document.getElementById('gsPricePresetsWrap');
    if (presetsWrap) {
      presetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-price-preset') : null;
        if (!btn) return;
        gsState.priceText = btn.dataset.price || getActiveVariant().defaultPrice;
        clearSlotOverrideKey('priceText');
        const inp = document.getElementById('gsInputPrice');
        if (inp) inp.value = gsState.priceText;
        syncAutoPhonePctForMaster();
        saveGsState();
        renderGiaSocTab();
      });
    }

    const priceSlider = document.getElementById('gsRangePriceScale');
    if (priceSlider) {
      priceSlider.addEventListener('input', (e) => {
        gsState.priceScale = clampInt(e.target.value, 70, 125, 100);
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnResetPriceScale = document.getElementById('gsBtnResetPriceScale');
    if (btnResetPriceScale) {
      btnResetPriceScale.addEventListener('click', () => {
        gsState.priceScale = 100;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const chkBrand = document.getElementById('gsChkShowBrandBar');
    if (chkBrand) {
      chkBrand.addEventListener('change', (e) => {
        gsState.showBrandBar = !!e.target.checked;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const chkTime = document.getElementById('gsChkShowTime');
    if (chkTime) {
      chkTime.addEventListener('change', (e) => {
        gsState.showTime = !!e.target.checked;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnBw = document.getElementById('gsBtnModeBw');
    const btnYellow = document.getElementById('gsBtnModeYellow');
    if (btnBw) btnBw.addEventListener('click', () => { gsState.bgMode = 'bw'; saveGsState(); renderGiaSocTab(); });
    if (btnYellow) btnYellow.addEventListener('click', () => { gsState.bgMode = 'yellow'; saveGsState(); renderGiaSocTab(); });

    [1, 2, 4, 6].forEach(n => {
      const btn = document.getElementById(`gsBtnLayout${n}`);
      if (btn) {
        btn.addEventListener('click', () => {
          gsState.perPage = normalizePerPageForVariant(n);
          if (activeEditSlot !== null && activeEditSlot >= gsState.perPage) {
            activeEditSlot = null;
          }
          saveGsState();
          renderSlotEditorPanel();
          renderGiaSocTab();
        });
      }
    });

    // Bấm trực tiếp vào bất kỳ vùng chữ / giá nào trên từng sticker để nhập ngay tại chỗ (không qua khung sửa rời)
    const previewStage = document.getElementById('gsPreviewStage');
    if (previewStage) {
      previewStage.addEventListener('click', (e) => {
        const tgt = e && e.target ? e.target : null;
        if (!tgt) return;

        // Nếu bấm đúng vào ô input đang mở -> giữ nguyên không mở lại
        if (typeof tgt.closest === 'function' && tgt.closest('.gs-inline-editor-input, .gs-inline-editor-textarea')) {
          return;
        }

        // Nút đặt lại 1 ô về mẫu chung (↺)
        const resetBtn = typeof tgt.closest === 'function' ? tgt.closest('.gs-slot-reset-dot[data-reset-slot]') : null;
        if (resetBtn) {
          e.stopPropagation();
          const rIdx = parseInt(resetBtn.dataset.resetSlot, 10);
          if (!isNaN(rIdx)) {
            commitInlineFieldEditor(true);
            resetSlotOverride(rIdx);
          }
          return;
        }

        // Bấm trực tiếp vào vùng chữ / giá cụ thể trên sticker
        const hotspotEl = typeof tgt.closest === 'function'
          ? tgt.closest('.gs-inline-hotspot[data-slot-index][data-slot-key]')
          : null;
        if (hotspotEl) {
          const idx = parseInt(hotspotEl.dataset.slotIndex, 10);
          const key = hotspotEl.dataset.slotKey;
          if (!isNaN(idx) && key) {
            openInlineFieldEditor(idx, key, hotspotEl);
          }
          return;
        }

        // Fallback: bấm vào vùng trống của 1 sticker -> mở nhập ô đầu tiên của sticker đó
        const slotEl = typeof tgt.closest === 'function'
          ? tgt.closest('.gs-sticker-slot[data-slot-index]')
          : null;
        if (slotEl) {
          const idx = parseInt(slotEl.dataset.slotIndex, 10);
          if (!isNaN(idx)) {
            openSlotEditor(idx);
          }
        }
      });
    }

    const slotTabs = document.getElementById('gsSlotEditorTabs');
    if (slotTabs) {
      slotTabs.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('.gs-slot-tab-btn[data-slot-index]')
          : null;
        if (!btn) return;
        const idx = parseInt(btn.dataset.slotIndex, 10);
        if (!isNaN(idx)) openSlotEditor(idx);
      });
    }

    const slotFieldsWrap = document.getElementById('gsSlotEditorFields');
    if (slotFieldsWrap) {
      slotFieldsWrap.addEventListener('input', (e) => {
        const inp = e && e.target ? e.target : null;
        if (!inp || !inp.dataset || !inp.dataset.slotKey || activeEditSlot === null) return;
        const key = inp.dataset.slotKey;
        let val = inp.value;
        if (GS_PRICE_FORMAT_KEYS.has(key)) {
          const formatted = formatPriceWithDots(val);
          if (formatted !== val) {
            const prevPos = typeof inp.selectionStart === 'number' ? inp.selectionStart : val.length;
            inp.value = formatted;
            if (typeof inp.setSelectionRange === 'function') {
              const nextPos = computeCaretAfterDotFormat(val, formatted, prevPos);
              try {
                inp.setSelectionRange(nextPos, nextPos);
              } catch (err) { }
            }
          }
          val = formatted;
        }
        setSlotFieldValue(activeEditSlot, key, val);
      });
    }

    const btnResetAllSlots = document.getElementById('gsBtnResetAllSlots');
    if (btnResetAllSlots) btnResetAllSlots.addEventListener('click', resetAllSlotOverrides);

    const btnDirectPrint = document.getElementById('gsBtnDirectPrint');
    if (btnDirectPrint) {
      btnDirectPrint.addEventListener('click', () => {
        commitInlineFieldEditor(true);
        printGiaSocA4();
      });
    }

    const btnDirectCloneAll = document.getElementById('gsBtnDirectCloneToAll');
    if (btnDirectCloneAll) {
      btnDirectCloneAll.addEventListener('click', () => {
        commitInlineFieldEditor(true);
        applyCurrentSlotToAll(lastEditedSlotIdx);
      });
    }

    const btnDirectResetAll = document.getElementById('gsBtnDirectResetAll');
    if (btnDirectResetAll) {
      btnDirectResetAll.addEventListener('click', () => {
        commitInlineFieldEditor(true);
        resetAllSlotOverrides();
      });
    }

    const directLayoutPills = document.getElementById('gsDirectLayoutPills');
    if (directLayoutPills) {
      directLayoutPills.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('.gs-direct-layout-pill[data-per-page]')
          : null;
        if (!btn) return;
        commitInlineFieldEditor(true);
        gsState.perPage = normalizePerPageForVariant(parseInt(btn.dataset.perPage, 10));
        if (activeEditSlot !== null && activeEditSlot >= gsState.perPage) {
          activeEditSlot = null;
        }
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnCloseSlot = document.getElementById('gsBtnCloseSlotEditor');
    if (btnCloseSlot) btnCloseSlot.addEventListener('click', closeSlotEditor);

    const btnDoneSlot = document.getElementById('gsBtnDoneSlotEditor');
    if (btnDoneSlot) btnDoneSlot.addEventListener('click', closeSlotEditor);

    const btnResetCurSlot = document.getElementById('gsBtnResetCurrentSlot');
    if (btnResetCurSlot) {
      btnResetCurSlot.addEventListener('click', () => {
        if (activeEditSlot !== null) resetSlotOverride(activeEditSlot);
      });
    }

    const btnCopySlotAll = document.getElementById('gsBtnCopySlotToAll');
    if (btnCopySlotAll) btnCopySlotAll.addEventListener('click', applyCurrentSlotToAll);

    const btnNextSlot = document.getElementById('gsBtnNextSlot');
    if (btnNextSlot) {
      btnNextSlot.addEventListener('click', () => {
        if (activeEditSlot === null) return;
        const perPage = normalizePerPageForVariant(gsState.perPage);
        openSlotEditor((activeEditSlot + 1) % perPage);
      });
    }

    const sizeSlider = document.getElementById('gsRangeSizeMm');
    if (sizeSlider) {
      sizeSlider.addEventListener('input', (e) => {
        const spec = getGsLayoutSpec();
        gsState.sizeByLayout[gsState.perPage] = clampInt(e.target.value, spec.minMm, spec.maxMm, spec.defaultSizeMm);
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnResetSize = document.getElementById('gsBtnResetSize');
    if (btnResetSize) {
      btnResetSize.addEventListener('click', () => {
        const spec = getGsLayoutSpec();
        gsState.sizeByLayout[gsState.perPage] = spec.defaultSizeMm;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const chkCut = document.getElementById('gsChkCutGuides');
    if (chkCut) {
      chkCut.addEventListener('change', (e) => {
        gsState.showCutGuides = !!e.target.checked;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const qtyInp = document.getElementById('gsInputPageCount');
    if (qtyInp) {
      qtyInp.addEventListener('input', (e) => {
        gsState.pageCount = clampInt(e.target.value, 1, 50, 1);
        saveGsState();
        updateGsSummaryStats();
      });
    }

    document.querySelectorAll('.gs-page-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        gsState.pageCount = clampInt(btn.dataset.pages, 1, 50, 1);
        if (qtyInp) qtyInp.value = String(gsState.pageCount);
        saveGsState();
        updateGsSummaryStats();
      });
    });

    const btnViewA4 = document.getElementById('gsBtnViewA4');
    const btnViewSingle = document.getElementById('gsBtnViewSingle');
    if (btnViewA4) btnViewA4.addEventListener('click', () => { gsState.viewMode = 'a4'; saveGsState(); renderGiaSocTab(); });
    if (btnViewSingle) btnViewSingle.addEventListener('click', () => { gsState.viewMode = 'single'; saveGsState(); renderGiaSocTab(); });

    const btnPrint = document.getElementById('gsBtnPrintA4');
    if (btnPrint) btnPrint.addEventListener('click', printGiaSocA4);

    const btnPdf = document.getElementById('gsBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportGiaSocPdf);

    const btnPng = document.getElementById('gsBtnDownloadPng');
    if (btnPng) btnPng.addEventListener('click', downloadGiaSocPng);

    const scheduleActiveViewRescale = (delayMs) => {
      if (gsResizeTimer) clearTimeout(gsResizeTimer);
      gsResizeTimer = setTimeout(() => {
        if (GS_VARIANTS[activeView] && gsState.viewMode === 'a4') {
          applyGsPreviewScale();
        } else if (activeView === 'chuyenhang') {
          const shipWrap = document.getElementById('stShipPreviewWrap');
          if (shipWrap) fitShipSingleLineTexts(shipWrap);
        } else if (activeView === 'bienbantthh') {
          applyTthhPreviewScale();
        } else if (activeView === 'baogia') {
          applyBaoGiaPreviewScale();
        } else if (activeView === 'hopdong2026') {
          applyHopDongPreviewScale();
        }
      }, delayMs);
    };

    window.addEventListener('resize', () => scheduleActiveViewRescale(100));
    window.addEventListener('orientationchange', () => {
      scheduleActiveViewRescale(120);
      setTimeout(() => scheduleActiveViewRescale(60), 320);
    });
  }

  let savedBrandTitleBeforeSticker = null;

  function syncStickerHeaderActionsVisibility() {
    try {
      const sec = document.getElementById('sectionSticker');
      const isStickerVisible = !!(sec && sec.style && sec.style.display !== 'none');
      if (document.documentElement && document.documentElement.classList) {
        document.documentElement.classList.toggle('is-active-tab-sticker', isStickerVisible);
      }
      const brandTitle = typeof document.querySelector === 'function' ? document.querySelector('.brand-title') : null;
      if (brandTitle) {
        if (isStickerVisible) {
          if (savedBrandTitleBeforeSticker === null && brandTitle.textContent !== 'STICKER') {
            savedBrandTitleBeforeSticker = brandTitle.textContent;
          }
          brandTitle.textContent = 'STICKER';
        } else if (savedBrandTitleBeforeSticker !== null && brandTitle.textContent === 'STICKER') {
          brandTitle.textContent = savedBrandTitleBeforeSticker;
          savedBrandTitleBeforeSticker = null;
        }
      }
    } catch (e) { }
  }

  function bindHeaderActionsAutoHide() {
    syncStickerHeaderActionsVisibility();
    const sec = document.getElementById('sectionSticker');
    if (sec && typeof MutationObserver === 'function') {
      const obs = new MutationObserver(syncStickerHeaderActionsVisibility);
      obs.observe(sec, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    window.addEventListener('hashchange', () => setTimeout(syncStickerHeaderActionsVisibility, 0));
    document.querySelectorAll('.main-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => setTimeout(syncStickerHeaderActionsVisibility, 0));
    });
  }

  function cleanupLegacyStickerStorage() {
    try {
      [
        'phanca_giasoc_sticker_config_v4',
        'phanca_gachgia_sticker_config_v3',
        'phanca_gachgia1m_sticker_config_v3',
        'phanca_giamsoc_sticker_config_v3'
      ].forEach(k => {
        if (typeof localStorage.removeItem === 'function') localStorage.removeItem(k);
      });
    } catch (e) { }
  }

  // --------------------------------------------------------------------------
  // 7. TEM CHUYỂN HÀNG (KHO GỬI / KHO NHẬN / SỐ HÓA ĐƠN / NGÀY THÁNG / SỐ KIỆN)
  // --------------------------------------------------------------------------

  const SHIP_STORAGE_KEY = 'phanca_chuyenhang_sticker_config_v1';
  const SHIP_PER_PAGE = 5;

  function formatTodayDateVi() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  let shipState = {
    fromStore: '',
    invoiceNo: '',
    toStore: '',
    dateStr: formatTodayDateVi(),
    qty: 1
  };

  function loadShipState() {
    try {
      const raw = localStorage.getItem(SHIP_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.fromStore === 'string') shipState.fromStore = parsed.fromStore;
        if (typeof parsed.invoiceNo === 'string') shipState.invoiceNo = parsed.invoiceNo;
        if (typeof parsed.toStore === 'string') shipState.toStore = parsed.toStore;
        if (typeof parsed.dateStr === 'string' && parsed.dateStr.trim()) shipState.dateStr = parsed.dateStr;
        shipState.qty = clampInt(parsed.qty, 1, 100, 1);
      }
    } catch (e) { }
  }

  function saveShipState() {
    try {
      localStorage.setItem(SHIP_STORAGE_KEY, JSON.stringify(shipState));
    } catch (e) { }
  }

  function parseShipStoreText(raw) {
    const clean = toUpperVi(raw).replace(/\s*\r?\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    return { main: clean, addr: '' };
  }

  function getShipRouteLineSizeClass(txt) {
    const len = String(txt || '').length;
    if (len > 48) return ' is-xxlong';
    if (len > 36) return ' is-xlong';
    if (len > 26) return ' is-long';
    if (len > 19) return ' is-med';
    return '';
  }

  function fitShipSingleLineTexts(rootEl, safetyScale) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return;
    const factor = typeof safetyScale === 'number' && safetyScale > 0 && safetyScale <= 1 ? safetyScale : 1;
    const doc = rootEl.ownerDocument || document;
    const win = (doc && doc.defaultView) || window;
    const getCS = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null;
    try {
      const nodes = rootEl.querySelectorAll('.ship-store-main, .ship-col3-val, .ship-count-val');
      nodes.forEach(el => {
        if (!el || !el.style || !el.parentElement) return;
        el.style.fontSize = '';
        el.style.transform = '';
        const parent = el.parentElement;
        let avail = parent.clientWidth || 0;
        if (getCS && avail > 0) {
          const pcs = getCS(parent);
          const padX = (parseFloat(pcs.paddingLeft) || 0) + (parseFloat(pcs.paddingRight) || 0);
          avail = Math.max(0, avail - padX);
        }
        const limit = (avail - 2) * factor;
        const needed = el.scrollWidth || 0;
        if (avail <= 10 || needed <= limit) return;

        const basePx = getCS ? (parseFloat(getCS(el).fontSize) || 0) : 0;
        if (basePx > 6) {
          let targetPx = Math.max(6, basePx * (limit / needed));
          el.style.fontSize = `${targetPx.toFixed(2)}px`;
          for (let iter = 0; iter < 3; iter++) {
            const curW = el.scrollWidth || 0;
            if (curW <= limit || targetPx <= 6) break;
            targetPx = Math.max(6, targetPx * (limit / curW) * 0.985);
            el.style.fontSize = `${targetPx.toFixed(2)}px`;
          }
          const finalW = el.scrollWidth || 0;
          if (finalW > limit) {
            const ratio = Math.max(0.45, Math.min(1, limit / finalW));
            el.style.transform = `scale(${ratio.toFixed(4)})`;
          }
        } else {
          const ratio = Math.max(0.45, Math.min(1, limit / needed));
          if (ratio < 0.999) {
            el.style.transform = `scale(${ratio.toFixed(4)})`;
          }
        }
      });
    } catch (e) { }
  }

  function getShipInvoiceSizeClass(txt) {
    const len = String(txt || '').length;
    if (len > 14) return ' is-xlong';
    if (len > 9) return ' is-long';
    return '';
  }

  const SHIP_CHEVRON_PATH = 'M 10,2 L 160,2 Q 164,2 167,5.5 L 180,24.5 Q 182,27 180,29.5 L 167,48.5 Q 164,52 160,52 L 10,52 Q 2,52 2,44 L 2,10 Q 2,2 10,2 Z';

  const SHIP_SVG_TAG_FROM_BG = `<svg class="ship-tag-bg" viewBox="0 0 184 54" preserveAspectRatio="none" aria-hidden="true"><path d="${SHIP_CHEVRON_PATH}" fill="#000000" stroke="#000000" stroke-width="2"/></svg>`;
  const SHIP_SVG_TAG_TO_BG = `<svg class="ship-tag-bg" viewBox="0 0 184 54" preserveAspectRatio="none" aria-hidden="true"><path d="${SHIP_CHEVRON_PATH}" fill="none" stroke="#000000" stroke-width="2.8"/></svg>`;

  const SHIP_SVG_WAREHOUSE_FROM = `<svg class="ship-tag-icon" viewBox="0 0 36 32" fill="none" aria-hidden="true">
    <path d="M2,13 L18,3 L34,13" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6,13 L6,29 M30,13 L30,29 M6,13 L30,13" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="9.5" y="21.5" width="7" height="7" rx="0.8" fill="#ffffff"/>
    <rect x="18" y="21.5" width="8.5" height="7" rx="0.8" fill="#ffffff"/>
    <rect x="13.5" y="15.2" width="8.5" height="5.2" rx="0.8" fill="#ffffff"/>
    <line x1="17.8" y1="15.2" x2="17.8" y2="17.4" stroke="#000000" stroke-width="1.3"/>
    <line x1="22.2" y1="21.5" x2="22.2" y2="23.8" stroke="#000000" stroke-width="1.3"/>
  </svg>`;

  const SHIP_SVG_WAREHOUSE_TO = `<svg class="ship-tag-icon" viewBox="0 0 36 32" fill="none" aria-hidden="true">
    <path d="M2,13 L18,3 L34,13" stroke="#000000" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6,13 L6,29 M30,13 L30,29 M6,13 L30,13" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M8.5,19.5 L15.5,19.5 M13,16.8 L16,19.5 L13,22.2" stroke="#000000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="18.5" y="15.5" width="7.5" height="5.5" rx="0.8" fill="#000000"/>
    <rect x="12.5" y="22.2" width="6.5" height="6.5" rx="0.8" fill="#000000"/>
    <rect x="20.2" y="22.2" width="6.8" height="6.5" rx="0.8" fill="#000000"/>
  </svg>`;

  const SHIP_SVG_PIN = `<svg class="ship-pin-svg" viewBox="0 0 20 24" fill="none" aria-hidden="true">
    <path d="M10,1.5 C5.6,1.5 2.2,4.9 2.2,9.2 C2.2,14.5 10,21.5 10,21.5 C10,21.5 17.8,14.5 17.8,9.2 C17.8,4.9 14.4,1.5 10,1.5 Z" fill="#000000"/>
    <circle cx="10" cy="9.2" r="3" fill="#ffffff"/>
    <ellipse cx="10" cy="22.2" rx="5.5" ry="1.3" stroke="#000000" stroke-width="1.3" fill="none"/>
  </svg>`;

  const SHIP_SVG_BOX = `<svg class="ship-box-svg" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <polygon points="16,3 28,9.5 28,22.5 16,29 4,22.5 4,9.5" stroke="#000000" stroke-width="2.4" stroke-linejoin="round" fill="none"/>
    <polyline points="4,9.5 16,16 28,9.5" stroke="#000000" stroke-width="2.2" stroke-linejoin="round" fill="none"/>
    <line x1="16" y1="16" x2="16" y2="29" stroke="#000000" stroke-width="2.2"/>
    <polyline points="10,6.2 22,12.7 22,17.2" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </svg>`;

  const SHIP_SVG_DOC = `<svg class="ship-meta-icon" viewBox="0 0 32 36" fill="none" aria-hidden="true">
    <path d="M6,3 L20,3 L27,10 L27,31 Q27,33 25,33 L6,33 Q4,33 4,31 L4,5 Q4,3 6,3 Z" stroke="#000000" stroke-width="2.6" stroke-linejoin="round" fill="none"/>
    <polyline points="20,3 20,10 27,10" stroke="#000000" stroke-width="2.4" stroke-linejoin="round" fill="none"/>
    <line x1="9" y1="15.5" x2="22" y2="15.5" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="9" y1="21.5" x2="22" y2="21.5" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="9" y1="27.5" x2="17" y2="27.5" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;

  const SHIP_SVG_CAL = `<svg class="ship-meta-icon" viewBox="0 0 34 34" fill="none" aria-hidden="true">
    <rect x="3" y="6" width="28" height="25" rx="4" stroke="#000000" stroke-width="2.6" fill="none"/>
    <path d="M3,10 Q3,6 7,6 L27,6 Q31,6 31,10 L31,14 L3,14 Z" fill="#000000"/>
    <line x1="11" y1="2.5" x2="11" y2="9" stroke="#000000" stroke-width="3" stroke-linecap="round"/>
    <line x1="23" y1="2.5" x2="23" y2="9" stroke="#000000" stroke-width="3" stroke-linecap="round"/>
    <rect x="8.5" y="18" width="4.2" height="3.8" rx="0.6" fill="#000000"/>
    <rect x="14.9" y="18" width="4.2" height="3.8" rx="0.6" fill="#000000"/>
    <rect x="21.3" y="18" width="4.2" height="3.8" rx="0.6" fill="#000000"/>
    <rect x="8.5" y="24" width="4.2" height="3.8" rx="0.6" fill="#000000"/>
    <rect x="14.9" y="24" width="4.2" height="3.8" rx="0.6" fill="#000000"/>
    <rect x="21.3" y="24" width="4.2" height="3.8" rx="0.6" fill="#000000"/>
  </svg>`;

  function buildShipLabelHtml(idx, total, st) {
    const s = st || shipState;
    const fromParsed = parseShipStoreText(s.fromStore);
    const toParsed = parseShipStoreText(s.toStore);
    const invTxt = toUpperVi(s.invoiceNo);
    const dateTxt = String(s.dateStr == null ? '' : s.dateStr).trim() || formatTodayDateVi();

    const fromMainCls = getShipRouteLineSizeClass(fromParsed.main);
    const fromAddrCls = fromParsed.addr.length > 26 ? ' is-long' : '';
    const toMainCls = getShipRouteLineSizeClass(toParsed.main);
    const toAddrCls = toParsed.addr.length > 26 ? ' is-long' : '';

    const countStr = `${idx}/${total}`;
    const countSizeCls = countStr.length >= 6 ? ' is-compact' : '';
    const invSizeCls = getShipInvoiceSizeClass(invTxt);

    const fromInfoHtml = `
      <div class="ship-route-info">
        ${fromParsed.main ? `<span class="ship-store-main${fromMainCls}">${escapeHtml(fromParsed.main)}</span>` : ''}
        ${fromParsed.addr ? `<span class="ship-store-addr${fromAddrCls}">${SHIP_SVG_PIN}<span>${escapeHtml(fromParsed.addr)}</span></span>` : ''}
      </div>`;

    const toInfoHtml = `
      <div class="ship-route-info">
        ${toParsed.main ? `<span class="ship-store-main${toMainCls}">${escapeHtml(toParsed.main)}</span>` : ''}
        ${toParsed.addr ? `<span class="ship-store-addr${toAddrCls}">${SHIP_SVG_PIN}<span>${escapeHtml(toParsed.addr)}</span></span>` : ''}
      </div>`;

    const invValHtml = invTxt
      ? `<span class="ship-col3-val${invSizeCls}">${escapeHtml(invTxt)}</span>`
      : `<span class="ship-col3-val is-empty">—</span>`;

    return `
      <div class="ship-cut-frame">
        <div class="ship-label-box">
          <div class="ship-col-route">
            <div class="ship-route-row is-top">
              <div class="ship-tag is-from">${SHIP_SVG_TAG_FROM_BG}${SHIP_SVG_WAREHOUSE_FROM}<span class="ship-tag-text">KHO GỬI</span></div>
              ${fromInfoHtml}
            </div>
            <div class="ship-route-row is-bot">
              <div class="ship-tag is-to">${SHIP_SVG_TAG_TO_BG}${SHIP_SVG_WAREHOUSE_TO}<span class="ship-tag-text">KHO NHẬN</span></div>
              ${toInfoHtml}
            </div>
          </div>
          <div class="ship-col-count">
            <span class="ship-count-pill">SỐ KIỆN</span>
            <span class="ship-count-val${countSizeCls}">${countStr}</span>
            <div class="ship-count-foot"><span class="ship-count-line"></span>${SHIP_SVG_BOX}<span class="ship-count-line"></span></div>
          </div>
          <div class="ship-col-meta">
            <div class="ship-meta-row is-top">
              ${SHIP_SVG_DOC}
              <div class="ship-meta-text">
                <span class="ship-col3-lbl">SỐ HOÁ ĐƠN</span>
                ${invValHtml}
              </div>
            </div>
            <div class="ship-meta-row is-bot">
              ${SHIP_SVG_CAL}
              <div class="ship-meta-text">
                <span class="ship-col3-lbl">NGÀY THÁNG</span>
                <span class="ship-col3-val">${escapeHtml(dateTxt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildShipPrintPagesHtml(st) {
    const s = st || shipState;
    const total = clampInt(s.qty, 1, 100, 1);
    const pages = [];
    for (let start = 1; start <= total; start += SHIP_PER_PAGE) {
      const end = Math.min(total, start + SHIP_PER_PAGE - 1);
      let itemsHtml = '';
      for (let i = start; i <= end; i++) {
        itemsHtml += buildShipLabelHtml(i, total, s);
      }
      pages.push(`<div class="ship-a4-page">${itemsHtml}</div>`);
    }
    return pages.join('');
  }

  function syncShipInputsFromState() {
    const syncEl = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = val;
    };
    syncEl('stShipFromInput', shipState.fromStore || '');
    syncEl('stShipInvoiceInput', shipState.invoiceNo || '');
    syncEl('stShipToInput', shipState.toStore || '');
    syncEl('stShipDateInput', shipState.dateStr || formatTodayDateVi());
    syncEl('stShipQtyInput', String(clampInt(shipState.qty, 1, 100, 1)));
  }

  function renderShipTab() {
    syncShipInputsFromState();
    const wrap = document.getElementById('stShipPreviewWrap');
    if (!wrap) return;
    const total = clampInt(shipState.qty, 1, 100, 1);
    const pageCount = Math.ceil(total / SHIP_PER_PAGE);
    let html = '';
    if (total > 1) {
      html += `<div class="ship-preview-meta"><span>Tổng ${total} tem (1/${total} → ${total}/${total})</span><span>${pageCount} trang A4 đứng (${SHIP_PER_PAGE} tem/trang)</span></div>`;
    }
    for (let i = 1; i <= total; i++) {
      html += buildShipLabelHtml(i, total, shipState);
    }
    wrap.innerHTML = html;
    fitShipSingleLineTexts(wrap);
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(() => {
        if (activeView === 'chuyenhang') {
          const curWrap = document.getElementById('stShipPreviewWrap');
          if (curWrap) fitShipSingleLineTexts(curWrap);
        }
      });
    }
  }

  function printShipLabelsA4() {
    const total = clampInt(shipState.qty, 1, 100, 1);
    const pageCount = Math.ceil(total / SHIP_PER_PAGE);
    const pagesHtml = buildShipPrintPagesHtml(shipState);
    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = '297mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>In Tem Chuyển Hàng (${total} kiện • ${pageCount} trang A4)</title>
  <link rel="stylesheet" href="sticker-giasoc.css?v=20261223_v80">
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: auto;
      background: transparent;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .ship-a4-page {
      display: block;
      width: 100%;
      max-width: 210mm;
      height: auto;
      margin: 0 auto;
      box-sizing: border-box;
      padding: 6mm 0 0 0;
      background: transparent !important;
      overflow: visible;
    }
    .ship-a4-page + .ship-a4-page {
      page-break-before: always;
      break-before: page;
    }
    .ship-cut-frame {
      width: 190mm;
      max-width: calc(100% - 6mm);
      margin: 0 auto 3.2mm auto;
      padding: 2mm;
      border: 1.1pt dashed #64748b;
      box-sizing: border-box;
      background: transparent !important;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .ship-cut-frame:last-child {
      margin-bottom: 0;
    }
    .ship-label-box {
      width: 100%;
      height: 45mm;
      min-height: 45mm;
      margin: 0;
      border: 2.4pt solid #000000;
      border-radius: 0;
      background: transparent !important;
      grid-template-columns: 60% 16% 24%;
    }
    .ship-col-route {
      border-right: 2.2pt solid #000000;
      padding: 0 2.6mm;
    }
    .ship-route-row {
      gap: 2.4mm;
      padding: 1.4mm 0;
    }
    .ship-route-row.is-top {
      border-bottom: 1.8pt solid #000000;
    }
    .ship-tag {
      width: 32mm;
      height: 14.5mm;
      padding: 0 4mm 0 2.2mm;
      gap: 1.4mm;
    }
    .ship-tag-icon {
      width: 6.8mm;
      height: 6.2mm;
    }
    .ship-tag-text {
      font-size: 11pt;
      font-weight: 900;
    }
    .ship-store-main {
      font-size: 18.5pt;
      font-weight: 900;
      line-height: 1.55;
      white-space: nowrap;
      display: inline-block;
      transform-origin: left center;
    }
    .ship-col-count {
      border-right: 2.2pt solid #000000;
      padding: 2.2mm 1.8mm 1.8mm 1.8mm;
    }
    .ship-count-pill {
      font-size: 9.8pt;
      padding: 1.2mm 3.4mm;
      border-radius: 2mm;
    }
    .ship-count-val {
      font-size: 31pt;
      font-weight: 900;
      white-space: nowrap;
      display: inline-block;
      transform-origin: center center;
    }
    .ship-count-val.is-compact { font-size: 23.5pt; }
    .ship-count-foot { gap: 1.8mm; }
    .ship-count-line { height: 1.8pt; }
    .ship-box-svg { width: 7.4mm; height: 7.4mm; }
    .ship-col-meta { padding: 0 2.2mm; }
    .ship-meta-row { gap: 1.8mm; padding: 1.4mm 0; }
    .ship-meta-row.is-top { border-bottom: 1.8pt solid #000000; }
    .ship-meta-icon { width: 7.6mm; height: 8.4mm; }
    .ship-col3-lbl { font-size: 9.5pt; font-weight: 800; color: #000000; line-height: 1.25; }
    .ship-col3-val {
      font-size: 16pt;
      font-weight: 900;
      color: #000000;
      line-height: 1.42;
      white-space: nowrap;
      display: inline-block;
      transform-origin: left center;
    }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      if (iframe.contentWindow && typeof iframe.contentWindow.addEventListener === 'function') {
        iframe.contentWindow.addEventListener('beforeprint', () => {
          if (iframe.contentWindow && iframe.contentWindow.document && iframe.contentWindow.document.body) {
            fitShipSingleLineTexts(iframe.contentWindow.document.body, 0.97);
          }
        });
      }
      const doPrint = () => {
        if (iframe.contentWindow && iframe.contentWindow.document && iframe.contentWindow.document.body) {
          fitShipSingleLineTexts(iframe.contentWindow.document.body, 0.97);
        }
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      };
      const fReady = iframe.contentWindow && iframe.contentWindow.document && iframe.contentWindow.document.fonts
        ? iframe.contentWindow.document.fonts.ready
        : null;
      if (fReady && typeof fReady.then === 'function') {
        Promise.race([fReady, new Promise(res => setTimeout(res, 600))]).then(() => setTimeout(doPrint, 120));
      } else {
        setTimeout(doPrint, 220);
      }
    };
  }

  function bindShipEvents() {
    const bindAutoClear = (el, onClearEmpty) => {
      el.addEventListener('focus', () => {
        if (!el.dataset) el.dataset = {};
        el.dataset.prevValue = el.value;
        el.dataset.prevPlaceholder = el.placeholder || '';
        el.dataset.userEdited = '0';
        if (el.value) {
          el.placeholder = el.value;
          el.value = '';
        }
      });
      el.addEventListener('keydown', (e) => {
        if (e && (e.key === 'Backspace' || e.key === 'Delete')) {
          if (el.dataset) el.dataset.userEdited = '1';
          if (el.value === '' && typeof onClearEmpty === 'function') {
            onClearEmpty();
          }
        }
      });
      el.addEventListener('blur', () => {
        if (el.dataset && el.dataset.userEdited !== '1' && el.value === '' && el.dataset.prevValue) {
          el.value = el.dataset.prevValue;
        }
        if (el.dataset && typeof el.dataset.prevPlaceholder === 'string') {
          el.placeholder = el.dataset.prevPlaceholder;
        }
      });
    };

    const bindField = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      bindAutoClear(el, () => {
        if (key !== 'dateStr') {
          shipState[key] = '';
          saveShipState();
          renderShipTab();
        }
      });
      el.addEventListener('input', (e) => {
        if (el.dataset) el.dataset.userEdited = '1';
        shipState[key] = e && e.target ? e.target.value : el.value;
        saveShipState();
        renderShipTab();
      });
    };
    bindField('stShipFromInput', 'fromStore');
    bindField('stShipInvoiceInput', 'invoiceNo');
    bindField('stShipToInput', 'toStore');
    bindField('stShipDateInput', 'dateStr');

    const qtyEl = document.getElementById('stShipQtyInput');
    if (qtyEl) {
      bindAutoClear(qtyEl);
      qtyEl.addEventListener('input', (e) => {
        if (qtyEl.dataset) qtyEl.dataset.userEdited = '1';
        const raw = e && e.target ? e.target.value : qtyEl.value;
        if (String(raw).trim() === '') return;
        shipState.qty = clampInt(raw, 1, 100, 1);
        saveShipState();
        renderShipTab();
      });
      qtyEl.addEventListener('blur', () => {
        if (String(qtyEl.value).trim() === '') {
          qtyEl.value = String(clampInt(shipState.qty, 1, 100, 1));
        }
      });
    }

    const btnPrint = document.getElementById('stShipBtnPrint');
    if (btnPrint) {
      btnPrint.addEventListener('click', printShipLabelsA4);
    }
  }

  // --------------------------------------------------------------------------
  // 8. BIÊN BẢN TTHH (BIÊN BẢN GHI NHẬN TÌNH TRẠNG HÀNG HÓA — NHẬP TRỰC TIẾP)
  // --------------------------------------------------------------------------

  const TTHH_STORAGE_KEY = 'phanca_bienbantthh_config_v1';
  const TTHH_DEFAULT_STORE = '1841- ĐML_CMA_155A NGUYỄN TẤT THÀNH';
  const TTHH_MIN_ROWS = 1;
  const TTHH_MAX_ROWS = 30;
  const TTHH_LOGO_BG_SVG = '<svg class="tthh-logo-bg" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="40" fill="#6b6b6b"/></svg>';

  function createEmptyTthhRow() {
    return {
      item: '',
      qty: '',
      status: '',
      cause: '',
      action: '',
      invoiceNo: '',
      invoiceDate: ''
    };
  }

  function createDefaultTthhState() {
    return {
      dateStr: formatTodayDateVi(),
      storeName: TTHH_DEFAULT_STORE,
      qlstMsnv: '',
      qlstName: '',
      khoMsnv: '',
      khoName: '',
      sbhMsnv: '',
      sbhName: '',
      rows: [createEmptyTthhRow(), createEmptyTthhRow()]
    };
  }

  let tthhState = createDefaultTthhState();
  let tthhDmxLogoDataUrl = null;

  function loadTthhState() {
    const def = createDefaultTthhState();
    try {
      const raw = localStorage.getItem(TTHH_STORAGE_KEY);
      if (!raw) {
        tthhState = def;
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        tthhState = def;
        return;
      }
      if (typeof parsed.dateStr === 'string' && parsed.dateStr.trim()) def.dateStr = parsed.dateStr;
      if (typeof parsed.storeName === 'string') def.storeName = parsed.storeName;
      if (typeof parsed.qlstMsnv === 'string') def.qlstMsnv = parsed.qlstMsnv;
      if (typeof parsed.qlstName === 'string') def.qlstName = parsed.qlstName;
      if (typeof parsed.khoMsnv === 'string') def.khoMsnv = parsed.khoMsnv;
      if (typeof parsed.khoName === 'string') def.khoName = parsed.khoName;
      if (typeof parsed.sbhMsnv === 'string') def.sbhMsnv = parsed.sbhMsnv;
      if (typeof parsed.sbhName === 'string') def.sbhName = parsed.sbhName;
      if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
        def.rows = parsed.rows.slice(0, TTHH_MAX_ROWS).map(r => {
          const row = createEmptyTthhRow();
          if (r && typeof r === 'object') {
            if (typeof r.item === 'string') row.item = r.item;
            if (typeof r.qty === 'string') row.qty = r.qty;
            if (typeof r.status === 'string') row.status = r.status;
            if (typeof r.cause === 'string') row.cause = r.cause;
            if (typeof r.action === 'string') row.action = r.action;
            if (typeof r.invoiceNo === 'string') row.invoiceNo = r.invoiceNo;
            if (typeof r.invoiceDate === 'string') row.invoiceDate = r.invoiceDate;
          }
          return row;
        });
      }
    } catch (e) { }
    tthhState = def;
  }

  function saveTthhState() {
    try {
      localStorage.setItem(TTHH_STORAGE_KEY, JSON.stringify(tthhState));
    } catch (e) { }
  }

  function escapeTthhMultiline(val) {
    return escapeHtml(String(val == null ? '' : val)).replace(/\r?\n/g, '<br>');
  }

  function capitalizeTthhText(val) {
    const str = String(val == null ? '' : val);
    if (!str) return '';
    try {
      return str.replace(/(^|[\s/(\[_])(\p{L})/gu, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
    } catch (e) {
      return str.replace(/(^|[\s/(\[_])([^\s/(\[_])/g, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
    }
  }

  function buildTthhColgroupHtml() {
    return `
      <colgroup>
        <col style="width: 22.5%;">
        <col style="width: 6.2%;">
        <col style="width: 19.9%;">
        <col style="width: 17.1%;">
        <col style="width: 17.9%;">
        <col style="width: 7.5%;">
        <col style="width: 8.9%;">
      </colgroup>`;
  }

  function isTthhValueFilled(val) {
    return String(val == null ? '' : val).trim() !== '';
  }

  function buildTthhEditorHtml(st) {
    const s = st || tthhState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createEmptyTthhRow(), createEmptyTthhRow()];
    const logoSrc = tthhDmxLogoDataUrl || 'assets/dmx-logo-white.png';
    const filledCls = (v) => (isTthhValueFilled(v) ? ' is-filled' : '');

    const rowsHtml = rows.map((r, idx) => {
      const phItem = idx === 0 ? 'Nhập tên, MSP, IMEI...' : '';
      const phQty = idx === 0 ? 'SL' : '';
      const phStatus = idx === 0 ? 'Mô tả tình trạng...' : '';
      const phCause = idx === 0 ? 'Nguyên nhân...' : '';
      const phAction = idx === 0 ? 'Hướng xử lý...' : '';
      const phInvNo = idx === 0 ? 'Số HĐ' : '';
      const phInvDate = idx === 0 ? 'DD/MM/YYYY' : '';
      const canAdd = rows.length < TTHH_MAX_ROWS;
      const canDel = rows.length > TTHH_MIN_ROWS;

      return `
        <tr class="tthh-item-row" data-tthh-row-tr="${idx}">
          <td class="tthh-td${filledCls(r.item)}">
            <div class="tthh-cell-inner">
              <textarea class="tthh-textarea tthh-col-item tthh-auto-cap" rows="1" data-tthh-row="${idx}" data-tthh-col="item" data-tthh-cap="1" placeholder="${phItem}" aria-label="Tên + MSP + Imei dòng ${idx + 1}">${escapeHtml(r.item || '')}</textarea>
            </div>
          </td>
          <td class="tthh-td${filledCls(r.qty)}">
            <div class="tthh-cell-inner">
              <input type="text" class="tthh-input tthh-col-qty" data-tthh-row="${idx}" data-tthh-col="qty" value="${escapeHtml(r.qty || '')}" placeholder="${phQty}" autocomplete="off" aria-label="Số lượng dòng ${idx + 1}">
            </div>
          </td>
          <td class="tthh-td${filledCls(r.status)}">
            <div class="tthh-cell-inner is-left">
              <textarea class="tthh-textarea tthh-col-left tthh-auto-cap" rows="1" data-tthh-row="${idx}" data-tthh-col="status" data-tthh-cap="1" placeholder="${phStatus}" aria-label="Mô tả tình trạng hàng hóa dòng ${idx + 1}">${escapeHtml(r.status || '')}</textarea>
            </div>
          </td>
          <td class="tthh-td${filledCls(r.cause)}">
            <div class="tthh-cell-inner is-left">
              <textarea class="tthh-textarea tthh-col-left tthh-auto-cap" rows="1" data-tthh-row="${idx}" data-tthh-col="cause" data-tthh-cap="1" placeholder="${phCause}" aria-label="Nguyên nhân dòng ${idx + 1}">${escapeHtml(r.cause || '')}</textarea>
            </div>
          </td>
          <td class="tthh-td${filledCls(r.action)}">
            <div class="tthh-cell-inner is-left">
              <textarea class="tthh-textarea tthh-col-left tthh-auto-cap" rows="1" data-tthh-row="${idx}" data-tthh-col="action" data-tthh-cap="1" placeholder="${phAction}" aria-label="Hướng đề nghị xử lý dòng ${idx + 1}">${escapeHtml(r.action || '')}</textarea>
            </div>
          </td>
          <td class="tthh-td${filledCls(r.invoiceNo)}">
            <div class="tthh-cell-inner">
              <textarea class="tthh-textarea tthh-col-inv" rows="1" data-tthh-row="${idx}" data-tthh-col="invoiceNo" placeholder="${phInvNo}" aria-label="Số hóa đơn dòng ${idx + 1}">${escapeHtml(r.invoiceNo || '')}</textarea>
            </div>
          </td>
          <td class="tthh-td tthh-td-last${filledCls(r.invoiceDate)}">
            <div class="tthh-cell-inner">
              <input type="text" class="tthh-input tthh-col-inv" data-tthh-row="${idx}" data-tthh-col="invoiceDate" value="${escapeHtml(r.invoiceDate || '')}" placeholder="${phInvDate}" autocomplete="off" aria-label="Ngày hóa đơn dòng ${idx + 1}">
            </div>
            <div class="tthh-row-controls" aria-label="Thao tác dòng ${idx + 1}">
              <button type="button" class="tthh-row-ctrl-btn is-add" data-tthh-row-action="add-after" data-tthh-row-idx="${idx}" title="Thêm 1 dòng bên dưới dòng ${idx + 1}" aria-label="Thêm dòng bên dưới"${canAdd ? '' : ' disabled'}>+</button>
              <button type="button" class="tthh-row-ctrl-btn is-del" data-tthh-row-action="delete-row" data-tthh-row-idx="${idx}" title="Xoá dòng ${idx + 1}" aria-label="Xoá dòng ${idx + 1}"${canDel ? '' : ' disabled'}>&minus;</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    return `
      <table class="tthh-table">
        ${buildTthhColgroupHtml()}
        <tbody>
          <tr class="tthh-hdr-row">
            <td colspan="5" class="tthh-hdr-main-cell">
              <div class="tthh-hdr-flex">
                <div class="tthh-logo-box">
                  ${TTHH_LOGO_BG_SVG}
                  <img class="tthh-dmx-logo" src="${logoSrc}" alt="Điện máy XANH">
                </div>
                <div class="tthh-title-box">BIÊN BẢN GHI NHẬN TÌNH TRẠNG HÀNG HÓA</div>
              </div>
            </td>
            <td colspan="2" class="tthh-hdr-date-cell">
              <div class="tthh-date-line">
                <span class="tthh-static-lbl">Ngày lập:</span>
                <input type="text" class="tthh-input tthh-info-input tthh-date-input${filledCls(s.dateStr)}" data-tthh-field="dateStr" value="${escapeHtml(s.dateStr || '')}" placeholder="DD/MM/YYYY" autocomplete="off" aria-label="Ngày lập">
              </div>
            </td>
          </tr>

          <tr class="tthh-info-row">
            <td colspan="7" class="tthh-info-cell">
              <div class="tthh-store-line">
                <span class="tthh-lbl-bold">SIÊU THỊ:</span>
                <input type="text" class="tthh-input tthh-info-input tthh-store-input tthh-auto-cap${filledCls(s.storeName)}" data-tthh-field="storeName" data-tthh-cap="1" value="${escapeHtml(s.storeName || '')}" placeholder="Nhập tên siêu thị..." autocomplete="off" aria-label="Siêu thị">
              </div>

              <div class="tthh-staff-grid">
                <div class="tthh-staff-role">QUẢN LÝ SIÊU THỊ:</div>
                <div class="tthh-staff-key">MSNV:</div>
                <div><input type="text" class="tthh-input tthh-info-input tthh-staff-val${filledCls(s.qlstMsnv)}" data-tthh-field="qlstMsnv" value="${escapeHtml(s.qlstMsnv || '')}" placeholder="Nhập MSNV" autocomplete="off" aria-label="MSNV Quản lý siêu thị"></div>
                <div class="tthh-staff-spacer"></div>
                <div class="tthh-staff-key">Họ &amp; Tên:</div>
                <div><input type="text" class="tthh-input tthh-info-input tthh-staff-val tthh-auto-cap${filledCls(s.qlstName)}" data-tthh-field="qlstName" data-tthh-cap="1" value="${escapeHtml(s.qlstName || '')}" placeholder="Nhập họ &amp; tên" autocomplete="off" aria-label="Họ và tên Quản lý siêu thị"></div>
                <div class="tthh-staff-spacer"></div>

                <div class="tthh-staff-role">Nhân viên Kho:</div>
                <div class="tthh-staff-key">MSNV:</div>
                <div><input type="text" class="tthh-input tthh-info-input tthh-staff-val${filledCls(s.khoMsnv)}" data-tthh-field="khoMsnv" value="${escapeHtml(s.khoMsnv || '')}" placeholder="Nhập MSNV" autocomplete="off" aria-label="MSNV Nhân viên Kho"></div>
                <div class="tthh-staff-spacer"></div>
                <div class="tthh-staff-key">Họ &amp; Tên:</div>
                <div><input type="text" class="tthh-input tthh-info-input tthh-staff-val tthh-auto-cap${filledCls(s.khoName)}" data-tthh-field="khoName" data-tthh-cap="1" value="${escapeHtml(s.khoName || '')}" placeholder="Nhập họ &amp; tên" autocomplete="off" aria-label="Họ và tên Nhân viên Kho"></div>
                <div class="tthh-staff-spacer"></div>

                <div class="tthh-staff-role">Nhân viên sau bán hàng/Nhân viên giao hàng<br>(nếu hàng giao tại nhà)</div>
                <div class="tthh-staff-key">MSNV:</div>
                <div><input type="text" class="tthh-input tthh-info-input tthh-staff-val${filledCls(s.sbhMsnv)}" data-tthh-field="sbhMsnv" value="${escapeHtml(s.sbhMsnv || '')}" placeholder="Nhập MSNV" autocomplete="off" aria-label="MSNV Nhân viên sau bán hàng"></div>
                <div class="tthh-staff-spacer"></div>
                <div class="tthh-staff-key">Họ &amp; Tên:</div>
                <div><input type="text" class="tthh-input tthh-info-input tthh-staff-val tthh-auto-cap${filledCls(s.sbhName)}" data-tthh-field="sbhName" data-tthh-cap="1" value="${escapeHtml(s.sbhName || '')}" placeholder="Nhập họ &amp; tên" autocomplete="off" aria-label="Họ và tên Nhân viên sau bán hàng"></div>
                <div class="tthh-staff-spacer"></div>
              </div>

              <div class="tthh-intro-line">Chúng tôi cùng thống nhất ghi nhận tình trạng hàng hóa như sau:</div>
            </td>
          </tr>

          <tr class="tthh-th-main-row">
            <th rowspan="2" class="tthh-th">Tên + MSP + Imei</th>
            <th rowspan="2" class="tthh-th tthh-th-qty">Số lượng</th>
            <th rowspan="2" class="tthh-th">Mô tả tình trạng hàng hóa</th>
            <th rowspan="2" class="tthh-th">Nguyên nhân</th>
            <th rowspan="2" class="tthh-th">Hướng đề nghị xử lý</th>
            <th colspan="2" class="tthh-th tthh-th-invoice-top">Thông tin Hóa đơn xuất bán<br>nếu hàng đã đem giao cho<br>khách</th>
          </tr>
          <tr>
            <th class="tthh-th tthh-th-invoice-sub">Số hóa đơn</th>
            <th class="tthh-th tthh-th-invoice-sub">Ngày hóa đơn</th>
          </tr>

          ${rowsHtml}

          <tr class="tthh-sig-row">
            <td colspan="7" class="tthh-sig-cell">
              <div class="tthh-sig-grid">
                <div class="tthh-sig-col is-kho">
                  <span>NHÂN VIÊN KHO</span>
                  <span class="tthh-sig-name" data-tthh-sync-name="khoName">${escapeHtml(s.khoName || '')}</span>
                </div>
                <div></div>
                <div class="tthh-sig-col is-qlst">
                  <span>QLST</span>
                  <span class="tthh-sig-name" data-tthh-sync-name="qlstName">${escapeHtml(s.qlstName || '')}</span>
                </div>
                <div></div>
                <div class="tthh-sig-col is-sbh">
                  <span>NHÂN VIÊN SAU BÁN HÀNG</span>
                  <span class="tthh-sig-name" data-tthh-sync-name="sbhName">${escapeHtml(s.sbhName || '')}</span>
                </div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    `;
  }

  function buildTthhPrintHtml(st, logoSrcOverride) {
    const s = st || tthhState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createEmptyTthhRow(), createEmptyTthhRow()];
    const logoSrc = logoSrcOverride || tthhDmxLogoDataUrl || 'assets/dmx-logo-white.png';

    const rowsHtml = rows.map(r => `
      <tr class="tthh-item-row">
        <td class="tthh-td tthh-p-center">${escapeTthhMultiline(r.item || '')}</td>
        <td class="tthh-td tthh-p-qty">${escapeHtml(r.qty || '')}</td>
        <td class="tthh-td tthh-p-left">${escapeTthhMultiline(r.status || '')}</td>
        <td class="tthh-td tthh-p-left">${escapeTthhMultiline(r.cause || '')}</td>
        <td class="tthh-td tthh-p-left">${escapeTthhMultiline(r.action || '')}</td>
        <td class="tthh-td tthh-p-inv">${escapeTthhMultiline(r.invoiceNo || '')}</td>
        <td class="tthh-td tthh-p-inv">${escapeHtml(r.invoiceDate || '')}</td>
      </tr>`).join('');

    return `
      <div class="tthh-a4-page">
        <table class="tthh-table">
          ${buildTthhColgroupHtml()}
          <tbody>
            <tr class="tthh-hdr-row">
              <td colspan="5" class="tthh-hdr-main-cell">
                <div class="tthh-hdr-flex">
                  <div class="tthh-logo-box">
                    ${TTHH_LOGO_BG_SVG}
                    <img class="tthh-dmx-logo" src="${logoSrc}" alt="Điện máy XANH">
                  </div>
                  <div class="tthh-title-box">BIÊN BẢN GHI NHẬN TÌNH TRẠNG HÀNG HÓA</div>
                </div>
              </td>
              <td colspan="2" class="tthh-hdr-date-cell">
                <div class="tthh-date-line">
                  <span class="tthh-static-lbl">Ngày lập:</span>
                  <span>${escapeHtml(s.dateStr || '')}</span>
                </div>
              </td>
            </tr>

            <tr class="tthh-info-row">
              <td colspan="7" class="tthh-info-cell">
                <div class="tthh-store-line">
                  <span class="tthh-lbl-bold">SIÊU THỊ:</span>
                  <span>${escapeHtml(s.storeName || '')}</span>
                </div>

                <div class="tthh-staff-grid">
                  <div class="tthh-staff-role">QUẢN LÝ SIÊU THỊ:</div>
                  <div class="tthh-staff-key">MSNV:</div>
                  <div class="tthh-p-staff-val">${escapeHtml(s.qlstMsnv || '')}</div>
                  <div></div>
                  <div class="tthh-staff-key">Họ &amp; Tên:</div>
                  <div class="tthh-p-staff-val">${escapeHtml(s.qlstName || '')}</div>
                  <div></div>

                  <div class="tthh-staff-role">Nhân viên Kho:</div>
                  <div class="tthh-staff-key">MSNV:</div>
                  <div class="tthh-p-staff-val">${escapeHtml(s.khoMsnv || '')}</div>
                  <div></div>
                  <div class="tthh-staff-key">Họ &amp; Tên:</div>
                  <div class="tthh-p-staff-val">${escapeHtml(s.khoName || '')}</div>
                  <div></div>

                  <div class="tthh-staff-role">Nhân viên sau bán hàng/Nhân viên giao hàng<br>(nếu hàng giao tại nhà)</div>
                  <div class="tthh-staff-key">MSNV:</div>
                  <div class="tthh-p-staff-val">${escapeHtml(s.sbhMsnv || '')}</div>
                  <div></div>
                  <div class="tthh-staff-key">Họ &amp; Tên:</div>
                  <div class="tthh-p-staff-val">${escapeHtml(s.sbhName || '')}</div>
                  <div></div>
                </div>

                <div class="tthh-intro-line">Chúng tôi cùng thống nhất ghi nhận tình trạng hàng hóa như sau:</div>
              </td>
            </tr>

            <tr class="tthh-th-main-row">
              <th rowspan="2" class="tthh-th">Tên + MSP + Imei</th>
              <th rowspan="2" class="tthh-th tthh-th-qty">Số lượng</th>
              <th rowspan="2" class="tthh-th">Mô tả tình trạng hàng hóa</th>
              <th rowspan="2" class="tthh-th">Nguyên nhân</th>
              <th rowspan="2" class="tthh-th">Hướng đề nghị xử lý</th>
              <th colspan="2" class="tthh-th tthh-th-invoice-top">Thông tin Hóa đơn xuất bán<br>nếu hàng đã đem giao cho<br>khách</th>
            </tr>
            <tr>
              <th class="tthh-th tthh-th-invoice-sub">Số hóa đơn</th>
              <th class="tthh-th tthh-th-invoice-sub">Ngày hóa đơn</th>
            </tr>

            ${rowsHtml}

            <tr class="tthh-sig-row">
              <td colspan="7" class="tthh-sig-cell">
                <div class="tthh-sig-grid">
                  <div class="tthh-sig-col is-kho">
                    <span>NHÂN VIÊN KHO</span>
                    <span class="tthh-sig-name">${escapeHtml(s.khoName || '')}</span>
                  </div>
                  <div></div>
                  <div class="tthh-sig-col is-qlst">
                    <span>QLST</span>
                    <span class="tthh-sig-name">${escapeHtml(s.qlstName || '')}</span>
                  </div>
                  <div></div>
                  <div class="tthh-sig-col is-sbh">
                    <span>NHÂN VIÊN SAU BÁN HÀNG</span>
                    <span class="tthh-sig-name">${escapeHtml(s.sbhName || '')}</span>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function autoResizeTthhTextarea(ta) {
    if (!ta || !ta.style) return;
    ta.style.height = 'auto';
    const sh = ta.scrollHeight || 0;
    if (sh > 0) {
      ta.style.height = `${sh}px`;
    }
  }

  function autoResizeAllTthhTextareas() {
    const pageEl = document.getElementById('stTthhA4Page');
    if (!pageEl || typeof pageEl.querySelectorAll !== 'function') return;
    pageEl.querySelectorAll('textarea.tthh-textarea').forEach(autoResizeTthhTextarea);
  }

  let tthhMobileZoom = false;
  let bgMobileZoom = false;
  let hdMobileZoom = false;

  function getDocStageInnerWidth(stageEl) {
    if (!stageEl) return 794;
    const cw = stageEl.clientWidth || 0;
    if (cw > 40) {
      let padX = 24;
      try {
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
          const cs = window.getComputedStyle(stageEl);
          padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        }
      } catch (e) { }
      return Math.max(240, cw - padX);
    }
    const vw = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 794;
    return Math.max(240, vw - 24);
  }

  function syncDocZoomBtnUi(btnId, isZoomed) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    if (btn.classList) btn.classList.toggle('is-zoomed', !!isZoomed);
    btn.innerHTML = isZoomed
      ? '<i class="fa-solid fa-compress"></i> <span>Vừa màn hình</span>'
      : '<i class="fa-solid fa-magnifying-glass-plus"></i> <span>Phóng to</span>';
    btn.title = isZoomed
      ? 'Thu gọn toàn bộ trang vừa khít chiều ngang màn hình'
      : 'Phóng to để dễ nhập liệu trên điện thoại';
  }

  function applyTthhPreviewScale() {
    const stage = document.getElementById('stTthhPreviewStage');
    const scaleWrap = document.getElementById('stTthhScaleWrap');
    const pageEl = document.getElementById('stTthhA4Page');
    if (!stage || !scaleWrap || !pageEl) return;

    const pageW = pageEl.offsetWidth || 1122.5;
    const pageH = pageEl.offsetHeight || 793.7;
    const availW = getDocStageInnerWidth(stage);
    const fitScale = Math.min(1, availW / pageW);
    const scale = (tthhMobileZoom && fitScale < 0.78) ? Math.min(1, 0.78) : fitScale;

    const scaledW = Math.ceil(pageW * scale);
    const scaledH = Math.ceil(pageH * scale);
    const needsScroll = scaledW > availW + 2;

    pageEl.style.transformOrigin = 'top left';
    pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
    scaleWrap.style.width = `${scaledW}px`;
    scaleWrap.style.height = `${scaledH}px`;
    stage.style.justifyContent = needsScroll ? 'flex-start' : 'center';
  }

  function syncTthhActionButtons() {
    const count = tthhState.rows ? tthhState.rows.length : 0;
    const delBtn = document.getElementById('stTthhBtnDelRow');
    if (delBtn) {
      delBtn.disabled = count <= TTHH_MIN_ROWS;
    }
    const addBtn = document.getElementById('stTthhBtnAddRow');
    if (addBtn) {
      addBtn.disabled = count >= TTHH_MAX_ROWS;
    }
    const countPill = document.getElementById('stTthhRowCountPill');
    if (countPill) {
      countPill.textContent = `${count} dòng`;
    }
  }

  function insertTthhRowAt(afterIdx) {
    if (!tthhState.rows) tthhState.rows = [];
    if (tthhState.rows.length >= TTHH_MAX_ROWS) return;
    const insertIdx = typeof afterIdx === 'number' && !isNaN(afterIdx)
      ? Math.max(0, Math.min(tthhState.rows.length, afterIdx + 1))
      : tthhState.rows.length;
    tthhState.rows.splice(insertIdx, 0, createEmptyTthhRow());
    saveTthhState();
    renderTthhTab();
    const firstField = document.querySelector(`#stTthhA4Page [data-tthh-row="${insertIdx}"][data-tthh-col="item"]`);
    if (firstField && typeof firstField.focus === 'function') firstField.focus();
  }

  function deleteTthhRowAt(rowIdx) {
    if (!tthhState.rows || tthhState.rows.length <= TTHH_MIN_ROWS) return;
    const idx = typeof rowIdx === 'number' && !isNaN(rowIdx)
      ? Math.max(0, Math.min(tthhState.rows.length - 1, rowIdx))
      : tthhState.rows.length - 1;
    tthhState.rows.splice(idx, 1);
    saveTthhState();
    renderTthhTab();
    const focusIdx = Math.min(idx, tthhState.rows.length - 1);
    const firstField = document.querySelector(`#stTthhA4Page [data-tthh-row="${focusIdx}"][data-tthh-col="item"]`);
    if (firstField && typeof firstField.focus === 'function') firstField.focus();
  }

  function renderTthhTab() {
    const pageEl = document.getElementById('stTthhA4Page');
    if (!pageEl) return;
    pageEl.innerHTML = buildTthhEditorHtml(tthhState);
    syncTthhActionButtons();
    autoResizeAllTthhTextareas();
    applyTthhPreviewScale();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        autoResizeAllTthhTextareas();
        applyTthhPreviewScale();
      });
    }
  }

  async function ensureTthhLogoDataUrl() {
    if (tthhDmxLogoDataUrl) return tthhDmxLogoDataUrl;
    try {
      const resp = await fetch('assets/dmx-logo-white.png');
      if (resp && resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
        if (dataUrl) {
          tthhDmxLogoDataUrl = dataUrl;
          return dataUrl;
        }
      }
    } catch (e) { }
    return 'assets/dmx-logo-white.png';
  }

  async function printTthhA4() {
    const logoSrc = await ensureTthhLogoDataUrl();
    const contentHtml = buildTthhPrintHtml(tthhState, logoSrc);
    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '297mm';
    iframe.style.height = '210mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>Biên Bản Ghi Nhận Tình Trạng Hàng Hóa</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 297mm;
      background: #ffffff;
      color: #000000;
      font-family: 'Times New Roman', Times, Georgia, serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .tthh-a4-page {
      width: 297mm;
      min-height: 209mm;
      padding: 14mm 11mm 12mm 11mm;
      background: #ffffff;
    }
    .tthh-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-family: 'Times New Roman', Times, Georgia, serif;
      font-size: 11pt;
      line-height: 1.25;
      color: #000000;
    }
    .tthh-hdr-main-cell {
      padding: 0;
      border: 0.75pt solid #000000;
      border-right: none;
      vertical-align: middle;
    }
    .tthh-hdr-flex {
      display: flex;
      align-items: stretch;
      height: 15.8mm;
      width: 100%;
    }
    .tthh-logo-box {
      width: 48.56%;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.4mm 2.2mm;
      overflow: hidden;
      background: #6b6b6b !important;
      flex-shrink: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .tthh-logo-bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    .tthh-dmx-logo {
      position: relative;
      z-index: 1;
      max-width: 96%;
      max-height: 12.2mm;
      width: auto;
      height: auto;
      object-fit: contain;
      display: block;
    }
    .tthh-title-box {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1mm 2mm;
      text-align: center;
      font-size: 13.4pt;
      font-weight: 700;
      letter-spacing: 0.01em;
      line-height: 1.15;
      white-space: nowrap;
    }
    .tthh-hdr-date-cell {
      border: 0.75pt solid #000000;
      vertical-align: top;
      padding: 1.4mm 1.8mm;
      text-align: left;
    }
    .tthh-date-line {
      display: flex;
      align-items: baseline;
      gap: 1.4mm;
      font-size: 11pt;
      font-weight: 400;
      white-space: nowrap;
    }
    .tthh-info-cell {
      border-left: 0.75pt solid #000000;
      border-right: 0.75pt solid #000000;
      border-bottom: 0.75pt solid #000000;
      padding: 1.2mm 1.4mm 0.8mm 1.4mm;
      vertical-align: top;
    }
    .tthh-store-line {
      display: flex;
      align-items: baseline;
      gap: 1.4mm;
      font-size: 10.8pt;
      font-weight: 700;
      line-height: 1.3;
      margin-bottom: 0.5mm;
    }
    .tthh-lbl-bold { font-weight: 700; flex-shrink: 0; }
    .tthh-staff-grid {
      display: grid;
      grid-template-columns: 22.8% 6.4% 21.6% 3.2% 9.2% 24.0% 12.8%;
      align-items: center;
      row-gap: 0.45mm;
      font-size: 10.5pt;
      line-height: 1.26;
    }
    .tthh-staff-role { font-weight: 700; padding-right: 1.5mm; }
    .tthh-staff-key { font-weight: 400; white-space: nowrap; }
    .tthh-p-staff-val { text-align: center; font-weight: 700; }
    .tthh-intro-line {
      font-size: 10.6pt;
      font-weight: 700;
      line-height: 1.3;
      margin-top: 0.7mm;
    }
    .tthh-th {
      border: 0.75pt solid #000000;
      font-weight: 700;
      text-align: center;
      vertical-align: middle;
      padding: 1.2mm 0.8mm;
      font-size: 10.2pt;
      line-height: 1.22;
    }
    .tthh-th-qty { white-space: nowrap; padding: 1.2mm 0.4mm; font-size: 10pt; }
    .tthh-th-main-row { height: 14mm; }
    .tthh-th-invoice-top { font-size: 9.6pt; line-height: 1.18; padding: 1.2mm 1.2mm; }
    .tthh-th-invoice-sub { font-size: 9.8pt; padding: 0.9mm 0.8mm; height: 5.5mm; white-space: nowrap; }
    .tthh-item-row { page-break-inside: avoid; break-inside: avoid; }
    .tthh-td {
      border: 0.75pt solid #000000;
      vertical-align: middle;
      padding: 1.2mm 1.3mm;
      height: 15mm;
      font-size: 10pt;
      line-height: 1.25;
      word-wrap: break-word;
      overflow-wrap: break-word;
    }
    .tthh-p-center { text-align: center; }
    .tthh-p-qty { text-align: center; font-weight: 700; font-size: 10.5pt; }
    .tthh-p-left { text-align: left; }
    .tthh-p-inv { text-align: center; font-size: 9.8pt; }
    .tthh-sig-row { page-break-inside: avoid; break-inside: avoid; }
    .tthh-sig-cell {
      border: 0.75pt solid #000000;
      border-top: none;
      height: 30mm;
      vertical-align: top;
      padding: 1.5mm 0 2mm 0;
    }
    .tthh-sig-grid {
      display: grid;
      grid-template-columns: 22.8% 21.3% 26.1% 7.8% 22.0%;
      width: 100%;
      height: 100%;
      min-height: 26.5mm;
      align-items: stretch;
    }
    .tthh-sig-col {
      text-align: center;
      white-space: nowrap;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
    }
    .tthh-sig-col.is-kho, .tthh-sig-col.is-qlst, .tthh-sig-col.is-sbh { font-weight: 700; font-size: 10.5pt; }
    .tthh-sig-col.is-sbh { padding-right: 1.5mm; }
    .tthh-sig-name { font-weight: 700; font-size: 10.5pt; line-height: 1.2; min-height: 4.5mm; white-space: nowrap; }
  </style>
</head>
<body>${contentHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      const doPrint = () => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      };
      const img = iframe.contentWindow && iframe.contentWindow.document
        ? iframe.contentWindow.document.querySelector('img.tthh-dmx-logo')
        : null;
      if (img && !img.complete) {
        let done = false;
        const once = () => {
          if (done) return;
          done = true;
          setTimeout(doPrint, 80);
        };
        img.addEventListener('load', once, { once: true });
        img.addEventListener('error', once, { once: true });
        setTimeout(once, 900);
      } else {
        setTimeout(doPrint, 120);
      }
    };
  }

  function bindTthhEvents() {
    const pageEl = document.getElementById('stTthhA4Page');
    const isTthhEditableEl = (el) => !!(
      el &&
      (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') &&
      el.dataset &&
      (el.dataset.tthhField || (typeof el.dataset.tthhRow !== 'undefined' && el.dataset.tthhCol))
    );

    const syncTthhFilledClass = (el, valOverride) => {
      if (!el) return;
      const val = typeof valOverride === 'string' ? valOverride : el.value;
      const filled = isTthhValueFilled(val);
      if (el.classList && el.classList.contains('tthh-info-input')) {
        el.classList.toggle('is-filled', filled);
      }
      const td = typeof el.closest === 'function' ? el.closest('.tthh-td') : null;
      if (td && td.classList) {
        td.classList.toggle('is-filled', filled);
      }
    };

    const syncTthhSignatureNames = () => {
      if (!pageEl || typeof pageEl.querySelector !== 'function') return;
      ['khoName', 'qlstName', 'sbhName'].forEach((fieldKey) => {
        const sigEl = pageEl.querySelector(`[data-tthh-sync-name="${fieldKey}"]`);
        if (sigEl) sigEl.textContent = tthhState[fieldKey] || '';
      });
    };

    const writeTthhElToState = (el, val) => {
      if (!el || !el.dataset) return;
      if (el.dataset.tthhField) {
        const key = el.dataset.tthhField;
        tthhState[key] = val;
        if (key === 'khoName' || key === 'qlstName' || key === 'sbhName') {
          syncTthhSignatureNames();
        }
        saveTthhState();
      } else if (typeof el.dataset.tthhRow !== 'undefined' && el.dataset.tthhCol) {
        const rowIdx = parseInt(el.dataset.tthhRow, 10);
        const colKey = el.dataset.tthhCol;
        if (!isNaN(rowIdx) && tthhState.rows[rowIdx]) {
          tthhState.rows[rowIdx][colKey] = val;
          saveTthhState();
        }
      }
      syncTthhFilledClass(el, val);
    };

    const shouldAutoCapTthhEl = (el) => !!(el && el.dataset && el.dataset.tthhCap === '1');

    const applyAutoCapToInputEl = (el) => {
      if (!shouldAutoCapTthhEl(el)) return el ? el.value : '';
      const formatted = capitalizeTthhText(el.value);
      if (formatted !== el.value) {
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : null;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : null;
        el.value = formatted;
        if (start !== null && end !== null && typeof el.setSelectionRange === 'function') {
          try {
            el.setSelectionRange(start, end);
          } catch (err) { }
        }
      }
      return formatted;
    };

    if (pageEl) {
      pageEl.addEventListener('compositionstart', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isTthhEditableEl(el)) return;
        el.dataset.composing = '1';
      });

      pageEl.addEventListener('compositionend', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isTthhEditableEl(el)) return;
        el.dataset.composing = '0';
        el.dataset.userEdited = '1';
        const val = applyAutoCapToInputEl(el);
        writeTthhElToState(el, val);
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyTthhPreviewScale();
        }
      });

      pageEl.addEventListener('focusin', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isTthhEditableEl(el)) return;
        el.dataset.composing = '0';
        el.dataset.prevValue = el.value;
        el.dataset.prevPlaceholder = el.placeholder || '';
        el.dataset.userEdited = '0';
        if (el.value !== '') {
          el.placeholder = el.value;
          el.value = '';
        }
        syncTthhFilledClass(el, '');
      });

      pageEl.addEventListener('keydown', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isTthhEditableEl(el)) return;
        if (e && (e.key === 'Backspace' || e.key === 'Delete')) {
          el.dataset.userEdited = '1';
          if (el.value === '') {
            el.placeholder = el.dataset.prevPlaceholder || '';
            writeTthhElToState(el, '');
            if (el.tagName === 'TEXTAREA') {
              autoResizeTthhTextarea(el);
              applyTthhPreviewScale();
            }
          }
        } else if (e && e.key === 'Escape') {
          if (typeof el.dataset.prevValue === 'string') {
            el.value = el.dataset.prevValue;
            el.dataset.userEdited = '0';
            writeTthhElToState(el, el.dataset.prevValue);
          }
          if (typeof el.dataset.prevPlaceholder === 'string') {
            el.placeholder = el.dataset.prevPlaceholder;
          }
          if (el.tagName === 'TEXTAREA') {
            autoResizeTthhTextarea(el);
            applyTthhPreviewScale();
          }
          if (typeof el.blur === 'function') el.blur();
        }
      });

      pageEl.addEventListener('input', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isTthhEditableEl(el)) return;
        el.dataset.userEdited = '1';
        const isComposing = !!(e && e.isComposing) || el.dataset.composing === '1';
        const val = isComposing
          ? (shouldAutoCapTthhEl(el) ? capitalizeTthhText(el.value) : el.value)
          : applyAutoCapToInputEl(el);
        writeTthhElToState(el, val);
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyTthhPreviewScale();
        }
      });

      pageEl.addEventListener('focusout', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isTthhEditableEl(el)) return;
        el.dataset.composing = '0';
        if (el.dataset.userEdited !== '1' && el.value === '' && el.dataset.prevValue) {
          el.value = el.dataset.prevValue;
        } else if (el.dataset.userEdited === '1' && el.value !== '') {
          const val = applyAutoCapToInputEl(el);
          writeTthhElToState(el, val);
        }
        syncTthhFilledClass(el, el.value);
        if (typeof el.dataset.prevPlaceholder === 'string') {
          el.placeholder = el.dataset.prevPlaceholder;
        }
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyTthhPreviewScale();
        }
      });

      pageEl.addEventListener('click', (e) => {
        const target = e && e.target ? e.target : null;
        if (!target) return;
        const rowCtrlBtn = typeof target.closest === 'function' ? target.closest('[data-tthh-row-action]') : null;
        if (rowCtrlBtn && rowCtrlBtn.dataset) {
          e.stopPropagation();
          const action = rowCtrlBtn.dataset.tthhRowAction;
          const idx = parseInt(rowCtrlBtn.dataset.tthhRowIdx, 10);
          if (action === 'add-after') {
            insertTthhRowAt(idx);
          } else if (action === 'delete-row') {
            deleteTthhRowAt(idx);
          }
          return;
        }
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        const td = typeof target.closest === 'function' ? target.closest('.tthh-td, .tthh-hdr-date-cell') : null;
        if (td) {
          const field = td.querySelector('input, textarea');
          if (field && typeof field.focus === 'function') field.focus();
        }
      });
    }

    const btnAdd = document.getElementById('stTthhBtnAddRow');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        insertTthhRowAt();
      });
    }

    const btnDel = document.getElementById('stTthhBtnDelRow');
    if (btnDel) {
      btnDel.addEventListener('click', () => {
        deleteTthhRowAt();
      });
    }

    const btnReset = document.getElementById('stTthhBtnReset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        tthhState = createDefaultTthhState();
        saveTthhState();
        renderTthhTab();
      });
    }

    const btnZoom = document.getElementById('stTthhBtnZoom');
    if (btnZoom) {
      btnZoom.addEventListener('click', () => {
        tthhMobileZoom = !tthhMobileZoom;
        syncDocZoomBtnUi('stTthhBtnZoom', tthhMobileZoom);
        applyTthhPreviewScale();
        const stg = document.getElementById('stTthhPreviewStage');
        if (stg) stg.scrollLeft = 0;
      });
    }

    const btnPrint = document.getElementById('stTthhBtnPrint');
    if (btnPrint) {
      btnPrint.addEventListener('click', printTthhA4);
    }
  }

  // --------------------------------------------------------------------------
  // 9. BÁO GIÁ (BẢNG BÁO GIÁ — NHẬP TRỰC TIẾP A4 ĐỨNG, TỰ TÍNH THÀNH TIỀN)
  // --------------------------------------------------------------------------

  const BG_STORAGE_KEY = 'phanca_baogia_config_v1';
  const BG_MIN_ROWS = 1;
  const BG_MAX_ROWS = 30;
  const BG_SVG_BLACK_BG = '<svg class="bg-bar-svg" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="20" fill="#000000"/></svg>';
  const BG_SVG_TOTAL_BG = '<svg class="bg-bar-svg" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="20" fill="#e5e7f3"/></svg>';
  const BG_STYLE_ORDER = ['product', 'note', 'alert'];

  function formatBaoGiaDateObj(d) {
    const dt = d instanceof Date && !isNaN(d.getTime()) ? d : new Date();
    return `${dt.getDate()}/${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }

  function addDaysBaoGiaDate(dateStr, addDays) {
    const delta = typeof addDays === 'number' ? addDays : 7;
    const m = String(dateStr || '').trim().match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{2,4})$/);
    if (!m) {
      const d = new Date();
      d.setDate(d.getDate() + delta);
      return formatBaoGiaDateObj(d);
    }
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    let year = parseInt(m[3], 10);
    if (year < 100) year += 2000;
    const d = new Date(year, month - 1, day);
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + delta);
    return formatBaoGiaDateObj(d);
  }

  function parseBaoGiaNumber(raw, isQty) {
    if (typeof raw === 'number') return isFinite(raw) && raw >= 0 ? raw : 0;
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return 0;
    if (isQty) {
      s = s.replace(/,/g, '.').replace(/[^\d.]/g, '');
      const parts = s.split('.');
      if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
      const num = parseFloat(s);
      return isFinite(num) && num >= 0 ? num : 0;
    }
    // Money: comma is thousands separator, single dot is decimal point; multiple dots = VN thousands separators
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount >= 2) {
      s = s.replace(/\./g, '');
    }
    s = s.replace(/,/g, '').replace(/[^\d.]/g, '');
    const parts = s.split('.');
    if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
    const num = parseFloat(s);
    return isFinite(num) && num >= 0 ? num : 0;
  }

  function formatBaoGiaCommas(val) {
    if (typeof val === 'number') {
      if (!isFinite(val) || val < 0) return '';
      const rounded = Math.round(val * 100) / 100;
      const parts = String(rounded).split('.');
      const intFmt = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return parts.length > 1 ? `${intFmt}.${parts[1]}` : intFmt;
    }
    let s = String(val == null ? '' : val);
    if (!s.trim()) return '';
    // Multiple dots (e.g. pasted "12.990.000") -> treat as integer thousands separators
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount >= 2) {
      s = s.replace(/\./g, '');
    }
    // Strip everything except digits and decimal dot
    const clean = s.replace(/,/g, '').replace(/[^\d.]/g, '');
    if (!clean) return '';
    const dotIdx = clean.indexOf('.');
    let intPart = dotIdx >= 0 ? clean.slice(0, dotIdx) : clean;
    const decPart = dotIdx >= 0 ? clean.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2) : null;
    if (intPart === '' && decPart !== null) intPart = '0';
    intPart = intPart.replace(/^0+(?=\d)/, '');
    const intFmt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decPart !== null ? `${intFmt}.${decPart}` : intFmt;
  }

  function formatBaoGiaQty(val) {
    const clean = String(val == null ? '' : val).replace(/,/g, '.').replace(/[^\d.]/g, '');
    if (!clean) return '';
    const dotIdx = clean.indexOf('.');
    if (dotIdx < 0) return clean.replace(/^0+(?=\d)/, '');
    let intPart = clean.slice(0, dotIdx).replace(/^0+(?=\d)/, '');
    if (intPart === '') intPart = '0';
    const decPart = clean.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
    return `${intPart}.${decPart}`;
  }

  function computeBgMoneyCaret(rawVal, formattedVal, rawCaret) {
    if (typeof rawCaret !== 'number' || rawCaret < 0) return formattedVal.length;
    const before = String(rawVal || '').slice(0, rawCaret);
    const sigCount = before.replace(/[^\d.]/g, '').length;
    if (sigCount <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < formattedVal.length; i++) {
      if (/[\d.]/.test(formattedVal.charAt(i))) {
        seen++;
        if (seen >= sigCount) return i + 1;
      }
    }
    return formattedVal.length;
  }

  function createBaoGiaRow(style, stt) {
    return {
      stt: typeof stt === 'string' ? stt : '',
      desc: '',
      qty: '',
      retailPrice: '',
      salePrice: '',
      amountOverride: '',
      style: BG_STYLE_ORDER.includes(style) ? style : 'product'
    };
  }

  function createDefaultBaoGiaState() {
    const todayStr = formatBaoGiaDateObj(new Date());
    return {
      companyName: 'CHI NHÁNH CÔNG TY CỔ PHẦN ĐẦU TƯ ĐIỆN MÁY XANH',
      companyAddr: '155A, Nguyễn Tất Thành, P. Lý Văn Lâm, Tỉnh Cà Mau.',
      companyPhone: '1900232460',
      companyTax: '',
      custName: '',
      custPhone: '',
      custCompany: '',
      custTax: '',
      custAddr: '',
      quoteDate: todayStr,
      validUntil: addDaysBaoGiaDate(todayStr, 7),
      rows: [
        createBaoGiaRow('product', '1'),
        createBaoGiaRow('note', '')
      ],
      term1: '1. Giá trên đã bao gồm 8% VAT,',
      term2: '2. Thanh toán bằng chuyển khoản hoặc tiền mặt trước khi nhận hàng',
      term3: '3. Hàng hoá được bảo hành theo tiêu chuẩn nhà sản xuất và phân phối',
      term4: '4. Hàng hóa được giao tại 63 tỉnh thành',
      footerStore: 'ĐIỆN MÁY XANH - 155A NGUYỄN TẤT THÀNH',
      footerAddr: '155A, NGUYỄN TẤT THÀNH, P. LÝ VĂN LÂM, CÀ MAU',
      creator: ''
    };
  }

  let baoGiaState = createDefaultBaoGiaState();
  let baoGiaBrandDataUrl = null;
  let baoGiaExportingPdf = false;

  function buildBaoGiaFileBaseName(st) {
    const s = st || baoGiaState;
    const rawName = String(s.custCompany || '').trim() || String(s.custName || '').trim();
    const cleaned = rawName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'D')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80);
    return cleaned ? `BAOGIA_${cleaned}` : 'BAOGIA_KHACHHANG';
  }

  function loadBaoGiaState() {
    const def = createDefaultBaoGiaState();
    try {
      const raw = localStorage.getItem(BG_STORAGE_KEY);
      if (!raw) {
        baoGiaState = def;
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        baoGiaState = def;
        return;
      }
      [
        'companyName', 'companyAddr', 'companyPhone', 'companyTax',
        'custName', 'custPhone', 'custCompany', 'custTax', 'custAddr',
        'term1', 'term2', 'term3', 'term4',
        'footerStore', 'footerAddr', 'creator'
      ].forEach(k => {
        if (typeof parsed[k] === 'string') def[k] = parsed[k];
      });
      if (def.term1 === '1. Giá trên đã bao gồm 10% VAT,') {
        def.term1 = '1. Giá trên đã bao gồm 8% VAT,';
      }
      // Ngày báo giá luôn lấy theo ngày hiện tại, Hiệu lực đến = Ngày báo giá + 7 ngày
      const todayNow = formatBaoGiaDateObj(new Date());
      def.quoteDate = todayNow;
      def.validUntil = addDaysBaoGiaDate(todayNow, 7);
      if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
        def.rows = parsed.rows.slice(0, BG_MAX_ROWS).map(r => {
          const row = createBaoGiaRow(r && r.style, '');
          if (r && typeof r === 'object') {
            if (typeof r.stt === 'string') row.stt = r.stt;
            if (typeof r.desc === 'string') row.desc = r.desc;
            if (typeof r.qty === 'string') row.qty = formatBaoGiaQty(r.qty);
            if (typeof r.retailPrice === 'string') row.retailPrice = formatBaoGiaCommas(r.retailPrice);
            if (typeof r.salePrice === 'string') row.salePrice = formatBaoGiaCommas(r.salePrice);
            if (typeof r.amountOverride === 'string') {
              row.amountOverride = r.amountOverride.trim() === '-' ? '-' : formatBaoGiaCommas(r.amountOverride);
            }
          }
          return row;
        });
      }
    } catch (e) { }
    baoGiaState = def;
  }

  function saveBaoGiaState() {
    try {
      localStorage.setItem(BG_STORAGE_KEY, JSON.stringify(baoGiaState));
    } catch (e) { }
  }

  function computeBaoGiaRowAmount(row) {
    if (!row || typeof row !== 'object') return null;
    if (isTthhValueFilled(row.amountOverride)) {
      const ov = parseBaoGiaNumber(row.amountOverride, false);
      return ov > 0 ? Math.round(ov * 100) / 100 : null;
    }
    const qty = parseBaoGiaNumber(row.qty, true);
    const sale = parseBaoGiaNumber(row.salePrice, false);
    const retail = parseBaoGiaNumber(row.retailPrice, false);
    const unit = sale > 0 ? sale : retail;
    if (qty > 0 && unit > 0) {
      return Math.round(qty * unit * 100) / 100;
    }
    return null;
  }

  function computeBaoGiaTotal(rows) {
    if (!Array.isArray(rows)) return 0;
    let sum = 0;
    rows.forEach(r => {
      const amt = computeBaoGiaRowAmount(r);
      if (amt !== null && amt > 0) sum += amt;
    });
    return Math.round(sum * 100) / 100;
  }

  function getBaoGiaRowAmountDisplay(row) {
    if (row && isTthhValueFilled(row.amountOverride)) {
      const raw = String(row.amountOverride).trim();
      return raw === '-' ? '-' : (formatBaoGiaCommas(raw) || raw);
    }
    const amt = computeBaoGiaRowAmount(row);
    if (amt !== null) return formatBaoGiaCommas(amt);
    if (row && row.style === 'note' && isTthhValueFilled(row.desc)) return '-';
    return '';
  }

  function buildBaoGiaColgroupHtml() {
    return `
      <colgroup>
        <col style="width: 5.8%;">
        <col style="width: 46.2%;">
        <col style="width: 5.8%;">
        <col style="width: 13.5%;">
        <col style="width: 14.2%;">
        <col style="width: 14.5%;">
      </colgroup>`;
  }

  function buildBaoGiaEditorHtml(st) {
    const s = st || baoGiaState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createBaoGiaRow('product', '1')];
    const brandSrc = baoGiaBrandDataUrl || 'assets/baogia-brandbar-color.png';
    const fCls = (v) => (isTthhValueFilled(v) ? ' is-filled' : '');
    const totalNum = computeBaoGiaTotal(rows);
    const totalStr = totalNum > 0 ? formatBaoGiaCommas(totalNum) : '0';

    const rowsHtml = rows.map((r, idx) => {
      const styleKey = BG_STYLE_ORDER.includes(r.style) ? r.style : 'product';
      const isNoteLike = styleKey !== 'product';
      const numCellCls = (val) => {
        if (isTthhValueFilled(val)) return ' is-filled';
        return isNoteLike ? ' is-note-unused' : '';
      };
      const amtDisplay = getBaoGiaRowAmountDisplay(r);
      const amtCellCls = isTthhValueFilled(amtDisplay)
        ? ' is-filled'
        : (isNoteLike ? ' is-note-unused' : '');
      const styleBtnLbl = styleKey === 'note' ? 'I' : (styleKey === 'alert' ? 'Đ' : 'B');
      const styleBtnCls = styleKey === 'note' ? ' is-note' : (styleKey === 'alert' ? ' is-alert' : '');
      const styleTip = styleKey === 'product'
        ? 'Kiểu dòng: Sản phẩm (bấm để chuyển sang Ghi chú nghiêng)'
        : (styleKey === 'note'
          ? 'Kiểu dòng: Ghi chú nghiêng (bấm để chuyển sang Lưu ý đỏ)'
          : 'Kiểu dòng: Lưu ý đỏ (bấm để chuyển về Sản phẩm)');
      const phDesc = styleKey === 'note'
        ? '* Ghi chú bảo hành / vật tư kèm theo...'
        : (styleKey === 'alert'
          ? '* Lưu ý quan trọng cho khách...'
          : (idx === 0 ? 'Nhập tên sản phẩm, model...' : ''));
      const canAdd = rows.length < BG_MAX_ROWS;
      const canDel = rows.length > BG_MIN_ROWS;

      return `
        <tr class="bg-item-row style-${styleKey}" data-bg-row-tr="${idx}">
          <td class="bg-td bg-td-first${numCellCls(r.stt)}">
            <div class="bg-row-style-ctrl" aria-label="Đổi kiểu dòng ${idx + 1}">
              <button type="button" class="bg-row-style-btn${styleBtnCls}" data-bg-row-action="cycle-style" data-bg-row-idx="${idx}" title="${styleTip}">${styleBtnLbl}</button>
            </div>
            <div class="bg-cell-inner">
              <input type="text" class="bg-input bg-col-stt" data-bg-row="${idx}" data-bg-col="stt" value="${escapeHtml(r.stt || '')}" placeholder="${isNoteLike ? '' : String(idx + 1)}" autocomplete="off" aria-label="STT dòng ${idx + 1}">
            </div>
          </td>
          <td class="bg-td${fCls(r.desc)}">
            <div class="bg-cell-inner">
              <textarea class="bg-textarea bg-col-desc" rows="1" data-bg-row="${idx}" data-bg-col="desc" placeholder="${phDesc}" aria-label="Mô tả hàng hoá dòng ${idx + 1}">${escapeHtml(r.desc || '')}</textarea>
            </div>
          </td>
          <td class="bg-td${numCellCls(r.qty)}">
            <div class="bg-cell-inner">
              <input type="text" inputmode="decimal" class="bg-input bg-col-sl" data-bg-row="${idx}" data-bg-col="qty" data-bg-num="qty" value="${escapeHtml(r.qty || '')}" placeholder="${isNoteLike ? '' : 'SL'}" autocomplete="off" aria-label="Số lượng dòng ${idx + 1}">
            </div>
          </td>
          <td class="bg-td${numCellCls(r.retailPrice)}">
            <div class="bg-cell-inner">
              <input type="text" inputmode="decimal" class="bg-input bg-col-price" data-bg-row="${idx}" data-bg-col="retailPrice" data-bg-num="money" value="${escapeHtml(r.retailPrice || '')}" placeholder="${isNoteLike ? '' : 'Giá lẻ'}" autocomplete="off" aria-label="Giá bán lẻ dòng ${idx + 1}">
            </div>
          </td>
          <td class="bg-td${numCellCls(r.salePrice)}">
            <div class="bg-cell-inner">
              <input type="text" inputmode="decimal" class="bg-input bg-col-price" data-bg-row="${idx}" data-bg-col="salePrice" data-bg-num="money" value="${escapeHtml(r.salePrice || '')}" placeholder="${isNoteLike ? '' : 'Giá giảm'}" autocomplete="off" aria-label="Giá đã giảm dòng ${idx + 1}">
            </div>
          </td>
          <td class="bg-td bg-td-last${amtCellCls}">
            <div class="bg-cell-inner">
              <input type="text" inputmode="decimal" class="bg-input bg-col-amount" data-bg-row="${idx}" data-bg-col="amountOverride" data-bg-num="money" value="${escapeHtml(amtDisplay)}" placeholder="${isNoteLike ? '' : 'Tự tính'}" autocomplete="off" aria-label="Thành tiền dòng ${idx + 1}">
            </div>
            <div class="bg-row-controls" aria-label="Thao tác dòng ${idx + 1}">
              <button type="button" class="tthh-row-ctrl-btn is-add" data-bg-row-action="add-after" data-bg-row-idx="${idx}" title="Thêm 1 dòng bên dưới dòng ${idx + 1}" aria-label="Thêm dòng bên dưới"${canAdd ? '' : ' disabled'}>+</button>
              <button type="button" class="tthh-row-ctrl-btn is-del" data-bg-row-action="delete-row" data-bg-row-idx="${idx}" title="Xoá dòng ${idx + 1}" aria-label="Xoá dòng ${idx + 1}"${canDel ? '' : ' disabled'}>&minus;</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    return `
      <div class="bg-header-grid">
        <div class="bg-header-left">
          <input type="text" class="bg-input bg-company-input${fCls(s.companyName)}" data-bg-field="companyName" value="${escapeHtml(s.companyName || '')}" placeholder="Nhập tên công ty..." autocomplete="off" aria-label="Tên công ty">
          <div class="bg-field-line bg-red">
            <span class="bg-lbl">Địa chỉ:</span>
            <input type="text" class="bg-input bg-red${fCls(s.companyAddr)}" data-bg-field="companyAddr" value="${escapeHtml(s.companyAddr || '')}" placeholder="Nhập địa chỉ..." autocomplete="off" aria-label="Địa chỉ công ty">
          </div>
          <div class="bg-field-line bg-red is-gap-top">
            <span class="bg-lbl">Điện thoại:</span>
            <input type="text" class="bg-input bg-red${fCls(s.companyPhone)}" data-bg-field="companyPhone" value="${escapeHtml(s.companyPhone || '')}" placeholder="Nhập số điện thoại..." autocomplete="off" aria-label="Điện thoại công ty">
          </div>
          <div class="bg-field-line bg-red">
            <span class="bg-lbl">Mã số thuế:</span>
            <input type="text" class="bg-input bg-red${fCls(s.companyTax)}" data-bg-field="companyTax" value="${escapeHtml(s.companyTax || '')}" placeholder="Nhập mã số thuế..." autocomplete="off" aria-label="Mã số thuế công ty">
          </div>
        </div>
        <div class="bg-header-right">
          <img class="bg-brand-img" src="${brandSrc}" alt="thegioididong.com | Điện máy XANH">
          <div class="bg-doc-title">BẢNG BÁO GIÁ</div>
        </div>
      </div>

      <div class="bg-meta-grid">
        <div class="bg-meta-left">
          <div class="bg-black-bar">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Kính gửi Quý khách:</span></div>
          <div class="bg-cust-rows">
            <div class="bg-field-line bg-red">
              <span class="bg-lbl">Anh/ Chị:</span>
              <input type="text" class="bg-input bg-red tthh-auto-cap${fCls(s.custName)}" data-bg-field="custName" data-bg-cap="1" value="${escapeHtml(s.custName || '')}" placeholder="Nhập tên khách hàng..." autocomplete="off" aria-label="Tên khách hàng">
            </div>
            <div class="bg-field-line bg-red">
              <span class="bg-lbl">Điện thoại:</span>
              <input type="text" class="bg-input bg-red${fCls(s.custPhone)}" data-bg-field="custPhone" value="${escapeHtml(s.custPhone || '')}" placeholder="Nhập số điện thoại..." autocomplete="off" aria-label="Điện thoại khách hàng">
            </div>
            <div class="bg-field-line bg-red">
              <span class="bg-lbl">Tên công ty:</span>
              <textarea class="bg-textarea bg-red tthh-auto-cap${fCls(s.custCompany)}" rows="1" data-bg-field="custCompany" data-bg-cap="1" placeholder="Nhập tên công ty..." aria-label="Tên công ty khách hàng">${escapeHtml(s.custCompany || '')}</textarea>
            </div>
            <div class="bg-field-line bg-red">
              <span class="bg-lbl">MST :</span>
              <input type="text" class="bg-input bg-red${fCls(s.custTax)}" data-bg-field="custTax" value="${escapeHtml(s.custTax || '')}" placeholder="Nhập mã số thuế..." autocomplete="off" aria-label="Mã số thuế khách hàng">
            </div>
            <div class="bg-field-line bg-red">
              <span class="bg-lbl">Địa chỉ:</span>
              <textarea class="bg-textarea bg-red tthh-auto-cap${fCls(s.custAddr)}" rows="1" data-bg-field="custAddr" data-bg-cap="1" placeholder="Nhập địa chỉ..." aria-label="Địa chỉ khách hàng">${escapeHtml(s.custAddr || '')}</textarea>
            </div>
          </div>
        </div>
        <div class="bg-meta-right">
          <div class="bg-dates-grid">
            <span class="bg-date-lbl">Ngày báo giá:</span>
            <input type="text" class="bg-input bg-red${fCls(s.quoteDate)}" data-bg-field="quoteDate" value="${escapeHtml(s.quoteDate || '')}" placeholder="D/M/YYYY" autocomplete="off" aria-label="Ngày báo giá">
            <span class="bg-date-lbl">Hiệu lực đến:</span>
            <input type="text" class="bg-input${fCls(s.validUntil)}" data-bg-field="validUntil" value="${escapeHtml(s.validUntil || '')}" placeholder="D/M/YYYY" autocomplete="off" aria-label="Hiệu lực đến">
          </div>
        </div>
      </div>

      <table class="bg-table">
        ${buildBaoGiaColgroupHtml()}
        <thead>
          <tr>
            <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">STT</span></th>
            <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Mô tả hàng hoá</span></th>
            <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">SL</span></th>
            <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Giá bán lẻ</span></th>
            <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Giá đã giảm</span></th>
            <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Thành tiền</span></th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="bg-total-wrap">
        <div class="bg-total-label">Tổng cộng (VND)</div>
        <div class="bg-total-box">${BG_SVG_TOTAL_BG}<span class="bg-bar-text" data-bg-total-val="1">${escapeHtml(totalStr)}</span></div>
      </div>

      <div class="bg-terms-section">
        <div class="bg-black-bar">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Các điều khoản lưu ý</span></div>
        <div class="bg-terms-box">
          <textarea class="bg-textarea bg-term-line${fCls(s.term1)}" rows="1" data-bg-field="term1" placeholder="Điều khoản 1..." aria-label="Điều khoản 1">${escapeHtml(s.term1 || '')}</textarea>
          <textarea class="bg-textarea bg-term-line bg-red${fCls(s.term2)}" rows="1" data-bg-field="term2" placeholder="Điều khoản 2..." aria-label="Điều khoản 2">${escapeHtml(s.term2 || '')}</textarea>
          <textarea class="bg-textarea bg-term-line${fCls(s.term3)}" rows="1" data-bg-field="term3" placeholder="Điều khoản 3..." aria-label="Điều khoản 3">${escapeHtml(s.term3 || '')}</textarea>
          <textarea class="bg-textarea bg-term-line bg-red${fCls(s.term4)}" rows="1" data-bg-field="term4" placeholder="Điều khoản 4..." aria-label="Điều khoản 4">${escapeHtml(s.term4 || '')}</textarea>
        </div>
      </div>

      <div class="bg-footer-support">
        <div>Nếu quý khách cần hỗ trợ thêm thông tin, vui lòng liên hệ với:</div>
        <div class="bg-field-line bg-red">
          <span class="bg-lbl">Siêu thị :</span>
          <input type="text" class="bg-input bg-red${fCls(s.footerStore)}" data-bg-field="footerStore" value="${escapeHtml(s.footerStore || '')}" placeholder="Nhập tên siêu thị..." autocomplete="off" aria-label="Tên siêu thị liên hệ">
        </div>
        <div class="bg-field-line">
          <span class="bg-lbl">Địa chỉ:</span>
          <input type="text" class="bg-input${fCls(s.footerAddr)}" data-bg-field="footerAddr" value="${escapeHtml(s.footerAddr || '')}" placeholder="Nhập địa chỉ siêu thị..." autocomplete="off" aria-label="Địa chỉ siêu thị liên hệ">
        </div>
        <div class="bg-footer-thanks">Cảm ơn Quý khách đã cộng tác với Điện máy xanh!</div>
      </div>

      <div class="bg-footer-sig">
        <div class="bg-sig-title">Người lập báo giá</div>
        <input type="text" class="bg-input bg-sig-creator-input tthh-auto-cap${fCls(s.creator)}" data-bg-field="creator" data-bg-cap="1" value="${escapeHtml(s.creator || '')}" placeholder="Nhập họ tên - SĐT (VD: Võ Vũ Linh - 0943099221)" autocomplete="off" aria-label="Người lập báo giá">
      </div>
    `;
  }

  function buildBaoGiaPrintHtml(st, brandSrcOverride) {
    const s = st || baoGiaState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createBaoGiaRow('product', '1')];
    const brandSrc = brandSrcOverride || baoGiaBrandDataUrl || 'assets/baogia-brandbar-color.png';
    const totalNum = computeBaoGiaTotal(rows);
    const totalStr = totalNum > 0 ? formatBaoGiaCommas(totalNum) : '0';

    const rowsHtml = rows.map(r => {
      const styleKey = BG_STYLE_ORDER.includes(r.style) ? r.style : 'product';
      const amtDisplay = getBaoGiaRowAmountDisplay(r);
      return `
        <tr class="bg-item-row style-${styleKey}">
          <td class="bg-td bg-p-stt">${escapeHtml(r.stt || '')}</td>
          <td class="bg-td bg-p-desc">${escapeTthhMultiline(r.desc || '')}</td>
          <td class="bg-td bg-p-sl">${escapeHtml(r.qty || '')}</td>
          <td class="bg-td bg-p-price">${escapeHtml(r.retailPrice || '')}</td>
          <td class="bg-td bg-p-price">${escapeHtml(r.salePrice || '')}</td>
          <td class="bg-td bg-p-amount">${escapeHtml(amtDisplay)}</td>
        </tr>`;
    }).join('');

    const termLines = [
      { txt: s.term1, cls: '' },
      { txt: s.term2, cls: ' bg-red' },
      { txt: s.term3, cls: '' },
      { txt: s.term4, cls: ' bg-red' }
    ].filter(t => isTthhValueFilled(t.txt))
      .map(t => `<div class="bg-term-line${t.cls}">${escapeTthhMultiline(t.txt)}</div>`)
      .join('');

    return `
      <div class="bg-a4-page">
        <div class="bg-header-grid">
          <div class="bg-header-left">
            <div class="bg-company-txt">${escapeHtml(s.companyName || '')}</div>
            <div class="bg-field-line bg-red"><span class="bg-lbl">Địa chỉ:</span><span>${escapeHtml(s.companyAddr || '')}</span></div>
            <div class="bg-field-line bg-red is-gap-top"><span class="bg-lbl">Điện thoại:</span><span>${escapeHtml(s.companyPhone || '')}</span></div>
            <div class="bg-field-line bg-red"><span class="bg-lbl">Mã số thuế:</span><span>${escapeHtml(s.companyTax || '')}</span></div>
          </div>
          <div class="bg-header-right">
            <img class="bg-brand-img" src="${brandSrc}" alt="thegioididong.com | Điện máy XANH">
            <div class="bg-doc-title">BẢNG BÁO GIÁ</div>
          </div>
        </div>

        <div class="bg-meta-grid">
          <div class="bg-meta-left">
            <div class="bg-black-bar">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Kính gửi Quý khách:</span></div>
            <div class="bg-cust-rows">
              <div class="bg-field-line bg-red"><span class="bg-lbl">Anh/ Chị:</span><span>${escapeHtml(s.custName || '')}</span></div>
              <div class="bg-field-line bg-red"><span class="bg-lbl">Điện thoại:</span><span>${escapeHtml(s.custPhone || '')}</span></div>
              <div class="bg-field-line bg-red"><span class="bg-lbl">Tên công ty:</span><span>${escapeHtml(s.custCompany || '')}</span></div>
              <div class="bg-field-line bg-red"><span class="bg-lbl">MST :</span><span>${escapeHtml(s.custTax || '')}</span></div>
              <div class="bg-field-line bg-red"><span class="bg-lbl">Địa chỉ:</span><span>${escapeHtml(s.custAddr || '')}</span></div>
            </div>
          </div>
          <div class="bg-meta-right">
            <div class="bg-dates-grid">
              <span class="bg-date-lbl">Ngày báo giá:</span>
              <span class="bg-red">${escapeHtml(s.quoteDate || '')}</span>
              <span class="bg-date-lbl">Hiệu lực đến:</span>
              <span>${escapeHtml(s.validUntil || '')}</span>
            </div>
          </div>
        </div>

        <table class="bg-table">
          ${buildBaoGiaColgroupHtml()}
          <thead>
            <tr>
              <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">STT</span></th>
              <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Mô tả hàng hoá</span></th>
              <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">SL</span></th>
              <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Giá bán lẻ</span></th>
              <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Giá đã giảm</span></th>
              <th class="bg-th">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Thành tiền</span></th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="bg-total-wrap">
          <div class="bg-total-label">Tổng cộng (VND)</div>
          <div class="bg-total-box">${BG_SVG_TOTAL_BG}<span class="bg-bar-text">${escapeHtml(totalStr)}</span></div>
        </div>

        <div class="bg-terms-section">
          <div class="bg-black-bar">${BG_SVG_BLACK_BG}<span class="bg-bar-text">Các điều khoản lưu ý</span></div>
          <div class="bg-terms-box">${termLines}</div>
        </div>

        <div class="bg-footer-support">
          <div>Nếu quý khách cần hỗ trợ thêm thông tin, vui lòng liên hệ với:</div>
          <div class="bg-field-line bg-red"><span class="bg-lbl">Siêu thị :</span><span>${escapeHtml(s.footerStore || '')}</span></div>
          <div class="bg-field-line"><span class="bg-lbl">Địa chỉ:</span><span>${escapeHtml(s.footerAddr || '')}</span></div>
          <div class="bg-footer-thanks">Cảm ơn Quý khách đã cộng tác với Điện máy xanh!</div>
        </div>

        <div class="bg-footer-sig">
          <div class="bg-sig-title">Người lập báo giá</div>
          <div class="bg-sig-creator-txt">${escapeHtml(s.creator || '')}</div>
        </div>
      </div>
    `;
  }

  function autoResizeAllBaoGiaTextareas() {
    const pageEl = document.getElementById('stBgA4Page');
    if (!pageEl || typeof pageEl.querySelectorAll !== 'function') return;
    pageEl.querySelectorAll('textarea.bg-textarea').forEach(autoResizeTthhTextarea);
  }

  function applyBaoGiaPreviewScale() {
    const stage = document.getElementById('stBgPreviewStage');
    const scaleWrap = document.getElementById('stBgScaleWrap');
    const pageEl = document.getElementById('stBgA4Page');
    if (!stage || !scaleWrap || !pageEl) return;

    const pageW = pageEl.offsetWidth || 793.7;
    const pageH = pageEl.offsetHeight || 1122.5;
    const availW = getDocStageInnerWidth(stage);
    const fitScale = Math.min(1, availW / pageW);
    const scale = (bgMobileZoom && fitScale < 0.88) ? Math.min(1, 0.88) : fitScale;

    const scaledW = Math.ceil(pageW * scale);
    const scaledH = Math.ceil(pageH * scale);
    const needsScroll = scaledW > availW + 2;

    pageEl.style.transformOrigin = 'top left';
    pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
    scaleWrap.style.width = `${scaledW}px`;
    scaleWrap.style.height = `${scaledH}px`;
    stage.style.justifyContent = needsScroll ? 'flex-start' : 'center';
  }

  function syncBaoGiaActionButtons() {
    const count = baoGiaState.rows ? baoGiaState.rows.length : 0;
    const delBtn = document.getElementById('stBgBtnDelRow');
    if (delBtn) delBtn.disabled = count <= BG_MIN_ROWS;
    const addBtn = document.getElementById('stBgBtnAddRow');
    if (addBtn) addBtn.disabled = count >= BG_MAX_ROWS;
    const noteBtn = document.getElementById('stBgBtnAddNote');
    if (noteBtn) noteBtn.disabled = count >= BG_MAX_ROWS;
    const countPill = document.getElementById('stBgRowCountPill');
    if (countPill) countPill.textContent = `${count} dòng`;
  }

  function getNextBaoGiaStt() {
    let maxStt = 0;
    (baoGiaState.rows || []).forEach(r => {
      const n = parseInt(String(r && r.stt || '').trim(), 10);
      if (!isNaN(n) && n > maxStt) maxStt = n;
    });
    return String(maxStt + 1);
  }

  function insertBaoGiaRowAt(afterIdx, style) {
    if (!baoGiaState.rows) baoGiaState.rows = [];
    if (baoGiaState.rows.length >= BG_MAX_ROWS) return;
    const rowStyle = BG_STYLE_ORDER.includes(style) ? style : 'product';
    const nextStt = rowStyle === 'product' ? getNextBaoGiaStt() : '';
    const insertIdx = typeof afterIdx === 'number' && !isNaN(afterIdx)
      ? Math.max(0, Math.min(baoGiaState.rows.length, afterIdx + 1))
      : baoGiaState.rows.length;
    baoGiaState.rows.splice(insertIdx, 0, createBaoGiaRow(rowStyle, nextStt));
    saveBaoGiaState();
    renderBaoGiaTab();
    const firstField = document.querySelector(`#stBgA4Page [data-bg-row="${insertIdx}"][data-bg-col="desc"]`);
    if (firstField && typeof firstField.focus === 'function') firstField.focus();
  }

  function deleteBaoGiaRowAt(rowIdx) {
    if (!baoGiaState.rows || baoGiaState.rows.length <= BG_MIN_ROWS) return;
    const idx = typeof rowIdx === 'number' && !isNaN(rowIdx)
      ? Math.max(0, Math.min(baoGiaState.rows.length - 1, rowIdx))
      : baoGiaState.rows.length - 1;
    baoGiaState.rows.splice(idx, 1);
    saveBaoGiaState();
    renderBaoGiaTab();
    const focusIdx = Math.min(idx, baoGiaState.rows.length - 1);
    const firstField = document.querySelector(`#stBgA4Page [data-bg-row="${focusIdx}"][data-bg-col="desc"]`);
    if (firstField && typeof firstField.focus === 'function') firstField.focus();
  }

  function cycleBaoGiaRowStyle(rowIdx) {
    if (!baoGiaState.rows || !baoGiaState.rows[rowIdx]) return;
    const cur = baoGiaState.rows[rowIdx].style || 'product';
    const curPos = BG_STYLE_ORDER.indexOf(cur);
    baoGiaState.rows[rowIdx].style = BG_STYLE_ORDER[(curPos + 1) % BG_STYLE_ORDER.length];
    saveBaoGiaState();
    renderBaoGiaTab();
  }

  function renderBaoGiaTab() {
    const pageEl = document.getElementById('stBgA4Page');
    if (!pageEl) return;
    pageEl.innerHTML = buildBaoGiaEditorHtml(baoGiaState);
    syncBaoGiaActionButtons();
    autoResizeAllBaoGiaTextareas();
    applyBaoGiaPreviewScale();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        autoResizeAllBaoGiaTextareas();
        applyBaoGiaPreviewScale();
      });
    }
  }

  async function ensureBaoGiaBrandDataUrl() {
    if (baoGiaBrandDataUrl) return baoGiaBrandDataUrl;
    try {
      const resp = await fetch('assets/baogia-brandbar-color.png');
      if (resp && resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
        if (dataUrl) {
          baoGiaBrandDataUrl = dataUrl;
          return dataUrl;
        }
      }
    } catch (e) { }
    return 'assets/baogia-brandbar-color.png';
  }

  function buildBaoGiaPrintStyleCss(forHtml2Canvas) {
    return `
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 210mm;
      background: #ffffff;
      color: #000000;
      font-family: 'Times New Roman', Times, Georgia, serif;
      font-size: 10pt;
      line-height: 1.32;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .bg-a4-page {
      width: 210mm;
      min-height: 296mm;
      padding: 12mm 9.5mm 12mm 9.5mm;
      background: #ffffff;
      font-family: 'Times New Roman', Times, Georgia, serif;
      color: #000000;
      font-size: 10pt;
      line-height: 1.32;
    }
    .bg-header-grid { display: flex; align-items: flex-start; justify-content: space-between; gap: 3mm; }
    .bg-header-left { flex: 1; min-width: 0; }
    .bg-header-right { width: 85mm; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; }
    .bg-brand-img { width: 85mm; height: auto; display: block; }
    .bg-doc-title { margin-top: 5mm; font-size: 21.5pt; font-weight: 700; color: #000000; letter-spacing: 0.02em; line-height: 1.1; text-align: right; white-space: nowrap; }
    .bg-company-txt { font-size: 9.5pt; font-weight: 700; color: #000000; white-space: nowrap; }
    .bg-field-line { display: flex; align-items: baseline; gap: 1.4mm; margin-top: 0.6mm; font-size: 9.6pt; line-height: 1.35; }
    .bg-field-line.is-gap-top { margin-top: 3.5mm; }
    .bg-lbl { flex-shrink: 0; white-space: nowrap; }
    .bg-red { color: #a01d1d; }
    .bg-meta-grid { display: flex; align-items: flex-start; justify-content: space-between; gap: 4mm; margin-top: 2mm; }
    .bg-meta-left { width: 66%; min-width: 0; }
    .bg-meta-left .bg-black-bar { width: 85%; }
    .bg-meta-right { width: 32%; display: flex; flex-direction: column; align-items: flex-end; padding-top: 8.5mm; }
    .bg-black-bar { position: relative; background: #000000 !important; color: #ffffff !important; font-weight: 700; font-size: 10pt; line-height: 1.3; padding: 0.9mm 1.8mm; overflow: hidden; }
    .bg-bar-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: ${forHtml2Canvas ? 'none' : 'block'}; }
    .bg-bar-text { position: relative; z-index: 1; }
    .bg-cust-rows { margin-top: 2.5mm; display: flex; flex-direction: column; gap: 0.7mm; }
    .bg-dates-grid { display: grid; grid-template-columns: auto 25mm; align-items: baseline; column-gap: 3mm; row-gap: 1.2mm; font-size: 9.8pt; }
    .bg-date-lbl { color: #000000; text-align: right; white-space: nowrap; }
    .bg-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 4.5mm; font-size: 9.8pt; }
    .bg-th { position: relative; background: #000000 !important; color: #ffffff !important; font-weight: 700; font-size: 10.2pt; text-align: center; vertical-align: middle; padding: 1.4mm 1mm; border: 0.75pt solid #000000; white-space: nowrap; }
    .bg-item-row { page-break-inside: avoid; break-inside: avoid; }
    .bg-td { border: 0.75pt solid #000000; vertical-align: middle; padding: 1.3mm 1.5mm; min-height: 9mm; font-size: 9.8pt; line-height: 1.3; word-wrap: break-word; overflow-wrap: break-word; background: #ffffff; }
    .bg-p-stt { text-align: right; color: #a01d1d; }
    .bg-p-desc { text-align: left; font-weight: 700; color: #000000; }
    .bg-item-row.style-note .bg-p-desc { font-weight: 700; font-style: italic; color: #000000; }
    .bg-item-row.style-alert .bg-p-desc { font-weight: 700; font-style: normal; color: #a01d1d; }
    .bg-p-sl { text-align: right; font-weight: 700; color: #a01d1d; }
    .bg-p-price { text-align: right; font-weight: 700; color: #a01d1d; }
    .bg-p-amount { text-align: right; font-weight: 700; color: #a01d1d; }
    .bg-total-wrap { display: flex; align-items: flex-end; justify-content: flex-end; width: 100%; }
    .bg-total-label { font-weight: 700; font-size: 10.2pt; color: #000000; padding: 0 2.5mm 1.5mm 0; white-space: nowrap; }
    .bg-total-box { position: relative; width: 14.5%; min-height: 11.5mm; background: #e5e7f3 !important; display: flex; align-items: flex-end; justify-content: flex-end; padding: 1.5mm 1.6mm; font-weight: 700; font-size: 10.2pt; color: #000000; overflow: hidden; }
    .bg-terms-section { width: 100%; page-break-inside: avoid; break-inside: avoid; }
    .bg-terms-box { width: 68.5%; border: 1pt solid #000000; border-top: none; padding: 1.5mm 2mm 3mm 1.8mm; display: flex; flex-direction: column; gap: 0.8mm; }
    .bg-term-line { font-size: 9.8pt; line-height: 1.32; }
    .bg-footer-support { margin-top: 7mm; font-size: 10pt; line-height: 1.42; page-break-inside: avoid; break-inside: avoid; }
    .bg-footer-thanks { margin-top: 0.8mm; font-weight: 700; font-style: italic; color: #000000; }
    .bg-footer-sig { margin-top: 4.5mm; margin-left: auto; width: 42%; text-align: center; page-break-inside: avoid; break-inside: avoid; }
    .bg-sig-title { font-weight: 700; font-size: 10.2pt; color: #000000; margin-bottom: 22mm; }
    .bg-sig-creator-txt { font-weight: 700; font-size: 9.8pt; color: #000000; }
    `;
  }

  async function printBaoGiaA4() {
    const brandSrc = await ensureBaoGiaBrandDataUrl();
    const contentHtml = buildBaoGiaPrintHtml(baoGiaState, brandSrc);
    const fileBase = buildBaoGiaFileBaseName(baoGiaState);
    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = '297mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>${escapeHtml(fileBase)}</title>
  <style>${buildBaoGiaPrintStyleCss(false)}</style>
</head>
<body>${contentHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      const doPrint = () => {
        const prevDocTitle = document.title;
        try { document.title = fileBase; } catch (e) { }
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          try { document.title = prevDocTitle; } catch (e) { }
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      };
      const img = iframe.contentWindow && iframe.contentWindow.document
        ? iframe.contentWindow.document.querySelector('img.bg-brand-img')
        : null;
      if (img && !img.complete) {
        let done = false;
        const once = () => {
          if (done) return;
          done = true;
          setTimeout(doPrint, 80);
        };
        img.addEventListener('load', once, { once: true });
        img.addEventListener('error', once, { once: true });
        setTimeout(once, 900);
      } else {
        setTimeout(doPrint, 120);
      }
    };
  }

  async function exportBaoGiaPdf() {
    if (baoGiaExportingPdf) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF ? window.jspdf.jsPDF : null;
    const h2c = typeof window.html2canvas === 'function' ? window.html2canvas : null;
    if (!jspdfLib || !h2c) {
      if (typeof showToast === 'function') showToast('Đang mở hộp thoại Lưu PDF trình duyệt...', 'info');
      return printBaoGiaA4();
    }

    const btnPdf = document.getElementById('stBgBtnExportPdf');
    const prevBtnHtml = btnPdf ? btnPdf.innerHTML : '';
    baoGiaExportingPdf = true;
    if (btnPdf) {
      btnPdf.disabled = true;
      btnPdf.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xuất PDF...';
    }

    let host = null;
    try {
      const brandSrc = await ensureBaoGiaBrandDataUrl();
      const fileName = `${buildBaoGiaFileBaseName(baoGiaState)}.pdf`;
      const contentHtml = buildBaoGiaPrintHtml(baoGiaState, brandSrc);

      host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.position = 'fixed';
      host.style.left = '-10000px';
      host.style.top = '0';
      host.style.width = '794px';
      host.style.background = '#ffffff';
      host.style.zIndex = '-1';
      host.innerHTML = `<style>${buildBaoGiaPrintStyleCss(true)}</style>${contentHtml}`;
      document.body.appendChild(host);

      const pageEl = host.querySelector('.bg-a4-page');
      if (!pageEl) throw new Error('Missing capture node');
      pageEl.style.width = '794px';
      pageEl.style.minHeight = '1122px';

      const imgs = Array.from(pageEl.querySelectorAll('img'));
      await Promise.all(imgs.map((img) => (
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
            setTimeout(res, 1000);
          })
      )));

      const captureW = pageEl.offsetWidth || 794;
      const captureH = Math.max(1122, pageEl.scrollHeight || pageEl.offsetHeight || 1122);
      const canvas = await h2c(pageEl, {
        scale: 2.5,
        width: captureW,
        height: captureH,
        windowWidth: captureW,
        windowHeight: captureH,
        backgroundColor: '#ffffff',
        useCORS: true,
        allowTaint: false,
        logging: false
      });

      const pdf = new jspdfLib({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const pageWmm = 210;
      const pageHmm = 297;
      const imgHmm = (canvas.height * pageWmm) / canvas.width;

      if (imgHmm <= pageHmm + 4) {
        const fitRatio = imgHmm > pageHmm ? (pageHmm / imgHmm) : 1;
        const drawW = pageWmm * fitRatio;
        const drawH = imgHmm * fitRatio;
        const drawX = (pageWmm - drawW) / 2;
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', drawX, 0, drawW, drawH, 'baogia_p1', 'FAST');
      } else {
        const sliceHpx = Math.floor((canvas.width * pageHmm) / pageWmm);
        let offsetY = 0;
        let pageIdx = 0;
        while (offsetY < canvas.height - 4) {
          const curH = Math.min(sliceHpx, canvas.height - offsetY);
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = curH;
          const sctx = sliceCanvas.getContext('2d');
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          sctx.drawImage(canvas, 0, offsetY, canvas.width, curH, 0, 0, canvas.width, curH);
          if (pageIdx > 0) pdf.addPage('a4', 'portrait');
          const curHmm = (curH * pageWmm) / canvas.width;
          pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, pageWmm, curHmm, `baogia_p${pageIdx + 1}`, 'FAST');
          offsetY += sliceHpx;
          pageIdx++;
        }
      }

      pdf.save(fileName);
      if (typeof showToast === 'function') {
        showToast(`Đã xuất file ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không xuất được PDF trực tiếp, đang mở hộp thoại In/Lưu PDF...', 'warning');
      }
      printBaoGiaA4();
    } finally {
      if (host && host.parentNode) host.parentNode.removeChild(host);
      baoGiaExportingPdf = false;
      if (btnPdf) {
        btnPdf.disabled = false;
        btnPdf.innerHTML = prevBtnHtml;
      }
    }
  }

  function bindBaoGiaEvents() {
    const pageEl = document.getElementById('stBgA4Page');
    const isBgEditableEl = (el) => !!(
      el &&
      (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') &&
      el.dataset &&
      (el.dataset.bgField || (typeof el.dataset.bgRow !== 'undefined' && el.dataset.bgCol))
    );

    const shouldAutoCapBgEl = (el) => !!(el && el.dataset && el.dataset.bgCap === '1');

    const syncBgFilledClass = (el, valOverride) => {
      if (!el) return;
      const val = typeof valOverride === 'string' ? valOverride : el.value;
      const filled = isTthhValueFilled(val);
      const td = typeof el.closest === 'function' ? el.closest('.bg-td') : null;
      if (td && td.classList) {
        td.classList.toggle('is-filled', filled);
      } else if (el.classList) {
        el.classList.toggle('is-filled', filled);
      }
    };

    const syncBgCalculatedAmounts = (changedRowIdx) => {
      if (!pageEl || typeof pageEl.querySelector !== 'function') return;
      if (typeof changedRowIdx === 'number' && baoGiaState.rows[changedRowIdx]) {
        const row = baoGiaState.rows[changedRowIdx];
        const amtInput = pageEl.querySelector(`[data-bg-row="${changedRowIdx}"][data-bg-col="amountOverride"]`);
        if (amtInput && document.activeElement !== amtInput) {
          const disp = getBaoGiaRowAmountDisplay(row);
          amtInput.value = disp;
          syncBgFilledClass(amtInput, disp);
        }
      }
      const totalEl = pageEl.querySelector('[data-bg-total-val="1"]');
      if (totalEl) {
        const totalNum = computeBaoGiaTotal(baoGiaState.rows);
        totalEl.textContent = totalNum > 0 ? formatBaoGiaCommas(totalNum) : '0';
      }
    };

    const formatBgElValue = (el) => {
      if (!el) return '';
      let val = el.value;
      if (el.dataset && el.dataset.bgNum === 'money') {
        const trimmed = val.trim();
        if (trimmed !== '-') {
          const caret = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
          const formatted = formatBaoGiaCommas(val);
          if (formatted !== val) {
            const nextCaret = computeBgMoneyCaret(val, formatted, caret);
            el.value = formatted;
            if (typeof el.setSelectionRange === 'function') {
              try { el.setSelectionRange(nextCaret, nextCaret); } catch (err) { }
            }
          }
          val = formatted;
        }
      } else if (el.dataset && el.dataset.bgNum === 'qty') {
        const caret = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
        const formatted = formatBaoGiaQty(val);
        if (formatted !== val) {
          const nextCaret = computeBgMoneyCaret(val, formatted, caret);
          el.value = formatted;
          if (typeof el.setSelectionRange === 'function') {
            try { el.setSelectionRange(nextCaret, nextCaret); } catch (err) { }
          }
        }
        val = formatted;
      } else if (shouldAutoCapBgEl(el)) {
        const formatted = capitalizeTthhText(val);
        if (formatted !== val) {
          const start = typeof el.selectionStart === 'number' ? el.selectionStart : null;
          const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : null;
          el.value = formatted;
          if (start !== null && end !== null && typeof el.setSelectionRange === 'function') {
            try { el.setSelectionRange(start, end); } catch (err) { }
          }
        }
        val = formatted;
      }
      return val;
    };

    const writeBgElToState = (el, val) => {
      if (!el || !el.dataset) return;
      if (el.dataset.bgField) {
        const key = el.dataset.bgField;
        baoGiaState[key] = val;
        if (key === 'quoteDate') {
          const nextValid = addDaysBaoGiaDate(val, 7);
          if (nextValid && /^\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}$/.test(String(val).trim())) {
            baoGiaState.validUntil = nextValid;
            const validEl = pageEl ? pageEl.querySelector('[data-bg-field="validUntil"]') : null;
            if (validEl && document.activeElement !== validEl) {
              validEl.value = nextValid;
              syncBgFilledClass(validEl, nextValid);
            }
          }
        }
        saveBaoGiaState();
      } else if (typeof el.dataset.bgRow !== 'undefined' && el.dataset.bgCol) {
        const rowIdx = parseInt(el.dataset.bgRow, 10);
        const colKey = el.dataset.bgCol;
        if (!isNaN(rowIdx) && baoGiaState.rows[rowIdx]) {
          baoGiaState.rows[rowIdx][colKey] = val;
          if (colKey === 'qty' || colKey === 'retailPrice' || colKey === 'salePrice') {
            baoGiaState.rows[rowIdx].amountOverride = '';
            syncBgCalculatedAmounts(rowIdx);
          } else if (colKey === 'amountOverride' || colKey === 'desc') {
            syncBgCalculatedAmounts(rowIdx);
          }
          saveBaoGiaState();
        }
      }
      syncBgFilledClass(el, val);
    };

    if (pageEl) {
      pageEl.addEventListener('compositionstart', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBgEditableEl(el)) return;
        el.dataset.composing = '1';
      });

      pageEl.addEventListener('compositionend', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBgEditableEl(el)) return;
        el.dataset.composing = '0';
        el.dataset.userEdited = '1';
        const val = formatBgElValue(el);
        writeBgElToState(el, val);
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyBaoGiaPreviewScale();
        }
      });

      pageEl.addEventListener('focusin', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBgEditableEl(el)) return;
        el.dataset.composing = '0';
        el.dataset.prevValue = el.value;
        el.dataset.prevPlaceholder = el.placeholder || '';
        el.dataset.userEdited = '0';
        if (el.value !== '') {
          el.placeholder = el.value;
          el.value = '';
        }
        syncBgFilledClass(el, '');
      });

      pageEl.addEventListener('keydown', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBgEditableEl(el)) return;
        if (e && (e.key === 'Backspace' || e.key === 'Delete')) {
          el.dataset.userEdited = '1';
          if (el.value === '') {
            el.placeholder = el.dataset.prevPlaceholder || '';
            writeBgElToState(el, '');
            if (el.tagName === 'TEXTAREA') {
              autoResizeTthhTextarea(el);
              applyBaoGiaPreviewScale();
            }
          }
        } else if (e && e.key === 'Escape') {
          if (typeof el.dataset.prevValue === 'string') {
            el.value = el.dataset.prevValue;
            el.dataset.userEdited = '0';
            writeBgElToState(el, el.dataset.prevValue);
          }
          if (typeof el.dataset.prevPlaceholder === 'string') {
            el.placeholder = el.dataset.prevPlaceholder;
          }
          if (el.tagName === 'TEXTAREA') {
            autoResizeTthhTextarea(el);
            applyBaoGiaPreviewScale();
          }
          if (typeof el.blur === 'function') el.blur();
        }
      });

      pageEl.addEventListener('input', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBgEditableEl(el)) return;
        el.dataset.userEdited = '1';
        const isNumeric = !!(el.dataset && el.dataset.bgNum);
        const isComposing = !isNumeric && (!!(e && e.isComposing) || el.dataset.composing === '1');
        const val = isComposing
          ? (shouldAutoCapBgEl(el) ? capitalizeTthhText(el.value) : el.value)
          : formatBgElValue(el);
        writeBgElToState(el, val);
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyBaoGiaPreviewScale();
        }
      });

      pageEl.addEventListener('focusout', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBgEditableEl(el)) return;
        el.dataset.composing = '0';
        if (el.dataset.userEdited !== '1' && el.value === '' && el.dataset.prevValue) {
          el.value = el.dataset.prevValue;
        } else if (el.dataset.userEdited === '1' && el.value !== '') {
          const val = formatBgElValue(el);
          writeBgElToState(el, val);
        } else if (el.dataset.bgCol === 'amountOverride' && el.value === '') {
          const rowIdx = parseInt(el.dataset.bgRow, 10);
          if (!isNaN(rowIdx) && baoGiaState.rows[rowIdx]) {
            el.value = getBaoGiaRowAmountDisplay(baoGiaState.rows[rowIdx]);
          }
        }
        syncBgFilledClass(el, el.value);
        if (typeof el.dataset.prevPlaceholder === 'string') {
          el.placeholder = el.dataset.prevPlaceholder;
        }
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyBaoGiaPreviewScale();
        }
      });

      pageEl.addEventListener('click', (e) => {
        const target = e && e.target ? e.target : null;
        if (!target) return;
        const rowCtrlBtn = typeof target.closest === 'function' ? target.closest('[data-bg-row-action]') : null;
        if (rowCtrlBtn && rowCtrlBtn.dataset) {
          e.stopPropagation();
          const action = rowCtrlBtn.dataset.bgRowAction;
          const idx = parseInt(rowCtrlBtn.dataset.bgRowIdx, 10);
          if (action === 'add-after') {
            insertBaoGiaRowAt(idx, 'product');
          } else if (action === 'delete-row') {
            deleteBaoGiaRowAt(idx);
          } else if (action === 'cycle-style') {
            cycleBaoGiaRowStyle(idx);
          }
          return;
        }
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        const td = typeof target.closest === 'function' ? target.closest('.bg-td') : null;
        if (td) {
          const field = td.querySelector('input, textarea');
          if (field && typeof field.focus === 'function') field.focus();
        }
      });
    }

    const btnAdd = document.getElementById('stBgBtnAddRow');
    if (btnAdd) btnAdd.addEventListener('click', () => insertBaoGiaRowAt(undefined, 'product'));

    const btnAddNote = document.getElementById('stBgBtnAddNote');
    if (btnAddNote) btnAddNote.addEventListener('click', () => insertBaoGiaRowAt(undefined, 'note'));

    const btnDel = document.getElementById('stBgBtnDelRow');
    if (btnDel) btnDel.addEventListener('click', () => deleteBaoGiaRowAt());

    const btnReset = document.getElementById('stBgBtnReset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        baoGiaState = createDefaultBaoGiaState();
        saveBaoGiaState();
        renderBaoGiaTab();
      });
    }

    const btnZoom = document.getElementById('stBgBtnZoom');
    if (btnZoom) {
      btnZoom.addEventListener('click', () => {
        bgMobileZoom = !bgMobileZoom;
        syncDocZoomBtnUi('stBgBtnZoom', bgMobileZoom);
        applyBaoGiaPreviewScale();
        const stg = document.getElementById('stBgPreviewStage');
        if (stg) stg.scrollLeft = 0;
      });
    }

    const btnPdf = document.getElementById('stBgBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportBaoGiaPdf);

    const btnPrint = document.getElementById('stBgBtnPrint');
    if (btnPrint) btnPrint.addEventListener('click', printBaoGiaA4);
  }

  // --------------------------------------------------------------------------
  // 10. HỢP ĐỒNG MUA BÁN 2026 (3 TRANG A4 ĐỨNG — Ô TÔ VÀNG BÊN MUA & 2.2)
  // --------------------------------------------------------------------------

  const HD_STORAGE_KEY = 'phanca_hopdong2026_v1';
  const HD_MIN_ROWS = 1;
  const HD_MAX_ROWS = 25;

  const HD_SELLER_DEFAULT = {
    name: 'CHI NHÁNH CÔNG TY CỔ PHẦN ĐẦU TƯ ĐIỆN MÁY XANH',
    sigCompany: 'CÔNG TY CỔ PHẦN ĐẦU TƯ ĐIỆN MÁY XANH',
    addr: 'Số 2A, Đường Trần Hưng Đạo, Khóm 6, Phường Tân Thành, Tỉnh Cà Mau, Việt Nam.',
    office: 'ĐML_CMA_LVL - 155A Nguyễn Tất Thành',
    tax: '0303217354-006',
    phone: '18001060 – (+84) 8 38125957',
    account: '1243 666 888',
    bank: 'Vietcombank - CN Tân Bình',
    bankAddr: 'CN Tân Bình',
    repLine1: 'Ông/Bà: Đỗ Thị Thái Thanh',
    repLine2: 'Chức vụ: Giám Đốc Bán Hàng',
    repLine3: '(Theo giấy Uỷ Quyền số 12/2026/ĐMX/UQ ký ngày 24/03/2026)',
    sigName: 'ĐỖ THỊ THÁI THANH',
    sigRole: 'GIÁM ĐỐC BÁN HÀNG'
  };

  function createHopDongRow(stt) {
    return {
      stt: stt || '',
      desc: '',
      qty: '',
      unitPrice: '',
      amountOverride: ''
    };
  }

  function createDefaultHopDongState() {
    return {
      contractNo: '',
      signDay: '',
      signMonth: '',
      signYear: '2026',
      buyerName: '',
      buyerAddr: '',
      buyerTax: '',
      buyerPhone: '',
      buyerAccount: '',
      buyerBank: '',
      buyerRepHonorific: 'Ông',
      buyerRepName: '',
      buyerRepRole: '',
      deliveryAddr: '',
      vatRate: 8,
      amountWordsOverride: '',
      payDeadlineDay: '',
      payDeadlineMonth: '',
      autoSyncFromBaoGia: false,
      updatedDate: '',
      rows: [
        createHopDongRow('01'),
        createHopDongRow(''),
        createHopDongRow('')
      ]
    };
  }

  let hdState = createDefaultHopDongState();
  let hdActiveDocTab = 'hopdong';
  let hdResizeBound = false;
  let hdExportingPdf = false;

  function loadHopDongState() {
    const def = createDefaultHopDongState();
    try {
      const raw = localStorage.getItem(HD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const strKeys = [
            'contractNo', 'signDay', 'signMonth', 'signYear',
            'buyerName', 'buyerAddr', 'buyerTax', 'buyerPhone',
            'buyerAccount', 'buyerBank', 'buyerRepHonorific',
            'buyerRepName', 'buyerRepRole', 'deliveryAddr', 'amountWordsOverride',
            'payDeadlineDay', 'payDeadlineMonth', 'updatedDate'
          ];
          strKeys.forEach(k => {
            if (typeof parsed[k] === 'string') def[k] = parsed[k];
          });
          if (parsed.vatRate === 0 || parsed.vatRate === 8 || parsed.vatRate === 10) {
            def.vatRate = parsed.vatRate;
          }
          if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
            def.rows = parsed.rows.slice(0, HD_MAX_ROWS).map(r => ({
              stt: r && typeof r.stt === 'string' ? r.stt : '',
              desc: r && typeof r.desc === 'string' ? r.desc : '',
              qty: r && typeof r.qty === 'string' ? r.qty : '',
              unitPrice: r && typeof r.unitPrice === 'string' ? r.unitPrice : '',
              amountOverride: r && typeof r.amountOverride === 'string' ? r.amountOverride : ''
            }));
          }
        }
      }
    } catch (e) { }
    hdState = def;
  }

  function saveHopDongState() {
    try {
      localStorage.setItem(HD_STORAGE_KEY, JSON.stringify(hdState));
    } catch (e) { }
  }

  const HD_UPDATE_NOTICE_TEXT = 'HỢP ĐỒNG MUA BÁN CÔNG TY ĐƯỢC A MIÊNG 12233 CẬP NHẬT NGÀY 17/12/2026.';

  function formatHopDongTodayStr() {
    return formatBaoGiaDateObj(new Date());
  }

  function updateHopDongSyncBannerUi() {
    const banner = document.getElementById('stHdSyncBanner');
    const headEl = document.getElementById('stHdSyncHeadline');
    if (banner && banner.classList) {
      banner.classList.remove('is-idle');
    }
    if (headEl) headEl.textContent = HD_UPDATE_NOTICE_TEXT;
  }

  function parseHopDongInt(raw) {
    const digits = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!digits) return 0;
    const n = parseInt(digits, 10);
    return isFinite(n) ? n : 0;
  }

  function parseHopDongQty(raw) {
    const cleaned = String(raw == null ? '' : raw).trim().replace(/,/g, '.').replace(/[^0-9.]/g, '');
    if (!cleaned) return 0;
    const n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  }

  function formatHopDongDots(raw) {
    if (typeof raw === 'number') {
      if (!isFinite(raw)) return '';
      const rounded = Math.round(raw);
      return rounded === 0 ? '0' : String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    const digits = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!digits) return '';
    const trimmed = digits.replace(/^0+(?=\d)/, '');
    return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function computeHopDongRowAmount(row) {
    if (!row || typeof row !== 'object') return null;
    if (isTthhValueFilled(row.amountOverride)) {
      const ov = parseHopDongInt(row.amountOverride);
      return ov > 0 ? ov : null;
    }
    const qty = parseHopDongQty(row.qty);
    const price = parseHopDongInt(row.unitPrice);
    if (qty > 0 && price > 0) {
      return Math.round(qty * price);
    }
    return null;
  }

  function computeHopDongSummary(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) ? s.rows : [];
    let totalInclVat = 0;
    rows.forEach(r => {
      const amt = computeHopDongRowAmount(r);
      if (amt !== null && amt > 0) totalInclVat += amt;
    });
    const rate = (s.vatRate === 0 || s.vatRate === 8 || s.vatRate === 10) ? s.vatRate : 8;
    const preTax = totalInclVat > 0 ? Math.round(totalInclVat / (1 + rate / 100)) : 0;
    const vatAmount = totalInclVat - preTax;
    return {
      totalInclVat,
      preTax,
      vatAmount,
      vatRate: rate,
      words: totalInclVat > 0 ? numberToVietnameseVndWords(totalInclVat) : ''
    };
  }

  function numberToVietnameseVndWords(amount) {
    const n = Math.round(Number(amount) || 0);
    if (n <= 0) return '';
    const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const readTriple = (num, hasHigher) => {
      const h = Math.floor(num / 100);
      const t = Math.floor((num % 100) / 10);
      const u = num % 10;
      const parts = [];
      if (h > 0 || hasHigher) {
        parts.push(`${digits[h]} trăm`);
      }
      if (t > 1) {
        parts.push(`${digits[t]} mươi`);
        if (u === 1) parts.push('mốt');
        else if (u === 5) parts.push('lăm');
        else if (u > 0) parts.push(digits[u]);
      } else if (t === 1) {
        parts.push('mười');
        if (u === 5) parts.push('lăm');
        else if (u > 0) parts.push(digits[u]);
      } else if (u > 0) {
        if (h > 0 || hasHigher) parts.push('lẻ');
        parts.push(digits[u]);
      }
      return parts.join(' ');
    };

    const units = ['', 'ngàn', 'triệu', 'tỷ', 'ngàn tỷ', 'triệu tỷ'];
    const groups = [];
    let temp = n;
    while (temp > 0) {
      groups.push(temp % 1000);
      temp = Math.floor(temp / 1000);
    }

    const words = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (g === 0) continue;
      const hasHigher = words.length > 0;
      const chunk = readTriple(g, hasHigher);
      if (chunk) {
        words.push(units[i] ? `${chunk} ${units[i]}` : chunk);
      }
    }
    if (!words.length) return '';
    const joined = words.join(' ').replace(/\s+/g, ' ').trim();
    const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
    const suffix = (n % 1000 === 0) ? ' đồng chẵn' : ' đồng';
    return capitalized + suffix;
  }

  function buildHopDongFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `HDMB2026_${slug}` : 'HDMB2026';
  }

  function getHopDongRowAmountDisplay(row) {
    if (row && isTthhValueFilled(row.amountOverride)) {
      return formatHopDongDots(row.amountOverride) || String(row.amountOverride).trim();
    }
    const amt = computeHopDongRowAmount(row);
    return amt !== null ? formatHopDongDots(amt) : '';
  }

  function getHopDongBuyerRepPrintText(s) {
    const hon = String(s.buyerRepHonorific || 'Ông').trim();
    const name = String(s.buyerRepName || '').trim();
    const role = String(s.buyerRepRole || '').trim();
    if (!name && !role) return '';
    if (name && role) return `${hon} ${name} - Chức vụ : ${role}`;
    if (name) return `${hon} ${name}`;
    return `Chức vụ : ${role}`;
  }

  function buildHopDongStaticClausesPage2AfterDeliveryHtml() {
    return `
      <div class="hd-art-heading"><u>ĐIỀU 3: THANH TOÁN</u></div>
      <p class="hd-p">3.1 &nbsp;Bên A sẽ thanh toán 100% Giá Sản Phẩm cho Bên B bằng các chuyển khoản vào tài khoản ngân hàng của Bên B sau khi Hợp Đồng được ký kết. Thông tin tài khoản ngân hàng của Bên B:</p>
      <ul class="hd-sub-list is-bank-list">
        <li><span class="hd-sub-bullet">-</span><span>Chủ tài khoản: ${escapeHtml(HD_SELLER_DEFAULT.sigCompany)}</span></li>
        <li><span class="hd-sub-bullet">-</span><span>Số tài khoản: <strong>${escapeHtml(HD_SELLER_DEFAULT.account)}</strong></span></li>
        <li><span class="hd-sub-bullet">-</span><span>Tại ngân hàng: <strong>${escapeHtml(HD_SELLER_DEFAULT.bank)}</strong></span></li>
        <li><span class="hd-sub-bullet">-</span><span>Địa chỉ ngân hàng: <strong>${escapeHtml(HD_SELLER_DEFAULT.bankAddr)}</strong></span></li>
      </ul>
      <p class="hd-p">3.2 &nbsp;Xuất hóa đơn:</p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span>Giao hàng khu vực Hồ Chí Minh: Bên B trực tiếp giao hàng và xuất hóa đơn cho Bên A</span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Giao hàng ở tỉnh: Bên B ủy quyền cho Chi nhánh của Bên B tại các tỉnh giao hàng và xuất hóa đơn cho Bên A.</span></li>
      </ul>

      <div class="hd-art-heading"><u>ĐIỀU 4:</u> CHÍNH SÁCH BẢO HÀNH, ĐỔI, TRẢ SẢN PHẨM VÀ HOÀN TIỀN</div>
      <p class="hd-p">4.1 &nbsp;Sản Phẩm do Bên B cung cấp sẽ được bảo hành theo tiêu chuẩn của nhà sản xuất hoặc nhà phân phối. Sản phẩm sẽ được kích hoạt bảo hành ngay tại thời điểm Bên B xuất hóa đơn VAT cho Bên A.</p>
      <p class="hd-p">4.2 &nbsp;Chính sách bảo hành của nhà sản xuất hoặc nhà phân phối được đính kèm theo sản phẩm hoặc có thể tham khảo tại website của nhà sản xuất hoặc nhà phân phối;</p>
      <p class="hd-p">4.3 &nbsp;Nếu sản phẩm có áp dụng chính sách đổi trả hoặc hoàn tiền của Bên B vui lòng xem chính sách tại website <u>https://www.dienmayxanh.com/bao-hanh-doi-tra</u> (hoặc <em><u>https://www.thegioididong.com/chinh-sach-bao-hanh-san-pham</u></em> áp dụng tùy từng loại sản phẩm). Bên B bảo lưu quyền thay đổi các chính sách này tại từng thời điểm và không cần sự chấp thuận của Bên A.</p>
      <p class="hd-p">4.4 &nbsp;Cho mục đích bảo hành hoặc khiếu nại về Sản Phẩm Bên A liên hệ số điện thoại như được công khai tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/.</p>

      <div class="hd-art-heading"><u>ĐIỀU 5:</u> NGHĨA VỤ CÁC BÊN</div>
      <p class="hd-p"><strong>5.1 &nbsp;&nbsp;&nbsp;Nghĩa vụ của Bên A:</strong></p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span>Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.</span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Thanh toán cho Bên A Giá Sản Phẩm và chi phí vật tư đúng và đầy đủ theo quy định Hợp Đồng này.</span></li>
        <li><span class="hd-sub-bullet">c.</span><span>Bên A đồng ý với chính sách thu thập thông tin và xử lý dữ liệu của Bên B theo các điều khoản và điều kiện đã được quy định tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/</span></li>
      </ul>
    `;
  }

  function buildHopDongStaticClausesPage3BeforeSigHtml() {
    return `
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">d.</span><span>Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.</span></li>
      </ul>
      <p class="hd-p"><strong>5.2 &nbsp;&nbsp;&nbsp;Nghĩa vụ của Bên B</strong></p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span>Đảm bảo cung cấp Sản Phẩm mới 100%, đúng với quy cách, giá cả, thời gian giao hàng theo cam kết tại Điều 1 và Điều 2 Hợp Đồng này.</span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.</span></li>
        <li><span class="hd-sub-bullet">c.</span><span>Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.</span></li>
      </ul>

      <div class="hd-art-heading"><u>ĐIỀU 6:</u> THỜI HẠN HỢP ĐỒNG</div>
      <p class="hd-p">Hợp Đồng này tự động chấm dứt trong trường hợp sau:</p>
      <p class="hd-p">6.1 &nbsp;Bên A không thực hiện nghĩa vụ thanh toán trong vòng 10 (mười) ngày làm việc kể từ Ngày Ký thì xem như Bên A không có nhu cầu mua hàng và Bên B không có nghĩa vụ giữ giá, hàng hóa cho Bên A. Khi đó, Hợp Đồng tự động chấm dứt. Trường hợp Bên A tiếp tục mua hàng thì Hai Bên phải ký lại Hợp Đồng mới; hoặc</p>
      <p class="hd-p">6.2 &nbsp;Bên A đã thực hiện nghĩa vụ thanh toán: Hợp đồng được tự động chấm dứt sau khi Hai Bên hoàn thành các nghĩa vụ quy định tại Hợp Đồng. Riêng các điều khoản về bảo hành vẫn có hiệu lực cho đến khi hết thời hạn bảo hành theo quy định của nhà sản xuất hoặc nhà phân phối.</p>

      <div class="hd-art-heading"><u>ĐIỀU 7:</u> CAM KẾT CHỐNG THAM NHŨNG</div>
      <p class="hd-p">7.1 &nbsp;Các bên cam kết tuân thủ luật pháp chống tham nhũng, không tham gia bất kỳ hành vi hối lộ, gian lận, tặng quà hoặc gợi ý tặng quà dưới bất kỳ hình thức nào cho nhân viên của bên kia nhằm đạt được lợi ích quá trình thực hiện hợp đồng. Nếu phát hiện vi phạm, bên bị vi phạm có quyền chấm dứt hợp đồng ngay lập tức, và bên vi phạm phải bồi thường mọi thiệt hại phát sinh.</p>
      <p class="hd-p">7.2 &nbsp;Bên Mua chỉ thanh toán số tiền đã được các bên thống nhất trong hợp đồng hoặc các văn bản thanh toán liên quan. Bên Mua chỉ thanh toán vào tài khoản của Bên Bán như trên và không được thanh toán vào bất kỳ tài khoản cá nhân/tổ chức nào khác.</p>

      <div class="hd-art-heading"><u>ĐIỀU 8:</u> CAM KẾT CHUNG</div>
      <p class="hd-p">8.1 &nbsp;Hai Bên cam kết thực hiện đúng những điều ghi trên Hợp Đồng này. Mọi sự thay đổi trong Hợp Đồng này phải lập phụ lục hợp đồng và phải có chữ ký xác nhận của cả Hai Bên. Nếu một trong Hai Bên cố ý vi phạm các điều khoản của Hợp Đồng này sẽ phải chịu trách nhiệm về các hành vi vi phạm đó.</p>
      <p class="hd-p">8.2 &nbsp;Trong trường hợp xảy ra tranh chấp, hai bên cố gắng cùng nhau bàn bạc các biện pháp giải quyết trên tinh thần hòa giải, có thiện chí và hợp tác. Nếu vẫn không thể thống nhất cách giải quyết thì hai bên sẽ đưa vụ việc ra Tòa án có thẩm quyền giải quyết, toàn bộ chi phí xét xử do bên thua chịu.</p>
      <p class="hd-p">8.3 &nbsp;Hợp đồng này được lập thành 02 (hai) bản, mỗi bên giữ 01 (một) bản có giá trị pháp lý như nhau.</p>
    `;
  }

  function buildHopDongStaticClausesPage2BeforeDeliveryHtml() {
    return `
      <p class="hd-p">1.2 &nbsp;Tổng tiền mà Bên A phải thanh toán cho Bên B theo quy định tại Điều 1.1 (“<strong>Giá Sản Phẩm</strong>”) là chi phí cố định không thay đổi trong suốt quá trình thực hiện Hợp Đồng và chưa bao gồm phần chi phí vật tư và/hoặc các chi phí khác phát sinh khi lắp đặt (nếu có). Các chi phí phát sinh này được quy định tại <strong>website: https://www.dienmayxanh.com/kinh-nghiem-hay/chinh-sach-giao-hang-lap-dat-1261528</strong> vào thời điểm lắp đặt.</p>
      <p class="hd-p">1.3 &nbsp;Giá Sản Phẩm được Bên A thanh toán cho Bên B theo quy định tại Điều 3 Hợp Đồng này. Chi phí vật tư và/hoặc chi phí khác phát sinh khi lắp đặt sẽ được thanh toán bằng tiền mặt/chuyển khoản ngay khi Bên B lắp đặt cho Bên A hoàn tất.</p>
      <p class="hd-p">1.4 &nbsp;Trường hợp Sản Phẩm cần lắp đặt thì Bên A chịu trách nhiệm chuẩn bị các thiết bị sau và điểm chờ đấu nối cụ thể:</p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span><strong>Điểm lắp đặt cao trên 4m (tính từ sàn)</strong> thì <strong>Bên A tự chuẩn bị thang phù hợp hoặc dàn giáo.</strong></span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Liên quan đến thiết bị cần cấp và thoát nước, Bên A cần phải có <strong>ống âm chờ cấp vào máy</strong> và ra <strong>các thiết bị sẵn tại vị trí lắp máy</strong> (Đầu chờ nước cấp, đầu ra nóng, Bộ pha nước ra nóng lạnh, ống thoát nước, v.v.).</span></li>
      </ul>

      <div class="hd-art-heading"><u>ĐIỀU 2: THỜI GIAN VÀ ĐỊA ĐIỂM GIAO HÀNG</u></div>
      <p class="hd-p">2.1 &nbsp;<strong>Thời gian giao hàng:</strong> Bên B thực hiện giao Hàng hóa trong vòng ba (03) kể từ ngày Bên B được Ngân hàng báo có đúng, đầy đủ Giá Sản Phẩm vào tài khoản ngân hàng của Bên B. Trường hợp ngày Ngân hàng báo có rơi vào thứ bảy, chủ nhật hoặc ngày nghỉ Lễ, Tết theo quy định pháp luật thì thời hạn bắt đầu được tính từ ngày làm việc tiếp theo hoặc theo thông báo của Bên B (tùy trường hợp).</p>
    `;
  }

  function buildHopDongEditorHtml(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createHopDongRow('01')];
    const sum = computeHopDongSummary(s);
    const fCls = (v) => (isTthhValueFilled(v) ? ' is-filled' : '');
    const repFilledCls = (isTthhValueFilled(s.buyerRepName) || isTthhValueFilled(s.buyerRepRole)) ? ' is-filled' : '';
    const wordsVal = isTthhValueFilled(s.amountWordsOverride) ? s.amountWordsOverride : sum.words;
    const preTaxTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
    const vatTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
    const totalTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';

    const canAdd = rows.length < HD_MAX_ROWS;
    const canDel = rows.length > HD_MIN_ROWS;

    const prodRowsHtml = rows.map((r, idx) => {
      const amtDisp = getHopDongRowAmountDisplay(r);
      const isFirst = idx === 0;
      const sttPh = isFirst ? '01' : '';
      return `
        <tr class="hd-prod-row${isFirst ? ' is-first-row' : ''}" data-hd-row-tr="${idx}">
          <td class="hd-prod-td${fCls(r.stt)}">
            <input type="text" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="stt" value="${escapeHtml(r.stt || '')}" placeholder="${sttPh}" autocomplete="off" aria-label="STT dòng ${idx + 1}">
          </td>
          <td class="hd-prod-td${fCls(r.desc)}">
            <textarea class="hd-inline-textarea" rows="1" data-hd-row="${idx}" data-hd-col="desc" placeholder="${isFirst ? 'Nhập tên sản phẩm, model...' : ''}" aria-label="Mô tả hàng hóa dòng ${idx + 1}">${escapeHtml(r.desc || '')}</textarea>
          </td>
          <td class="hd-prod-td${fCls(r.qty)}">
            <input type="text" inputmode="decimal" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="qty" data-hd-num="qty" value="${escapeHtml(r.qty || '')}" placeholder="${isFirst ? '1' : ''}" autocomplete="off" aria-label="Số lượng dòng ${idx + 1}">
          </td>
          <td class="hd-prod-td${fCls(r.unitPrice)}">
            <input type="text" inputmode="numeric" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="unitPrice" data-hd-num="money" value="${escapeHtml(r.unitPrice || '')}" placeholder="${isFirst ? 'Đơn giá' : ''}" autocomplete="off" aria-label="Đơn giá dòng ${idx + 1}">
          </td>
          <td class="hd-prod-td${fCls(amtDisp)}">
            <input type="text" inputmode="numeric" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="amountOverride" data-hd-num="money" value="${escapeHtml(amtDisp)}" placeholder="${isFirst ? 'Tự tính' : ''}" autocomplete="off" aria-label="Thành tiền dòng ${idx + 1}">
            <div class="hd-prod-row-ctrls" aria-label="Thao tác dòng ${idx + 1}">
              <button type="button" class="tthh-row-ctrl-btn is-add" data-hd-row-action="add-after" data-hd-row-idx="${idx}" title="Thêm 1 dòng bên dưới"${canAdd ? '' : ' disabled'}>+</button>
              <button type="button" class="tthh-row-ctrl-btn is-del" data-hd-row-action="delete-row" data-hd-row-idx="${idx}" title="Xoá dòng ${idx + 1}"${canDel ? '' : ' disabled'}>&minus;</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    const honOpts = ['Ông', 'Bà', 'Ông/Bà'].map(opt => (
      `<option value="${opt}"${(s.buyerRepHonorific || 'Ông') === opt ? ' selected' : ''}>${opt}</option>`
    )).join('');

    const sigBuyerNameHtml = isTthhValueFilled(s.buyerName)
      ? escapeHtml(String(s.buyerName).toUpperCase())
      : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên Bên Mua)</span>';
    const sigBuyerRepHtml = isTthhValueFilled(s.buyerRepName)
      ? escapeHtml(String(s.buyerRepName).toUpperCase())
      : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên đại diện)</span>';
    const sigBuyerRoleHtml = isTthhValueFilled(s.buyerRepRole)
      ? escapeHtml(String(s.buyerRepRole).toUpperCase())
      : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Chức vụ)</span>';

    const page1 = `
      <div class="hd-page-shell" data-hd-page-shell="1">
        <div class="hd-page-badge">Trang 1 / 3 — Thông tin Bên Mua, Bên Bán &amp; Điều 1</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page" data-hd-page="1">
            <div class="hd-page-body">
              <div class="hd-doc-title">HỢP ĐỒNG MUA BÁN</div>
              <div class="hd-doc-no">
                Số./No.: <input type="text" class="hd-inline-input hd-no-inp${fCls(s.contractNo)}" data-hd-doc-field="contractNo" value="${escapeHtml(s.contractNo || '')}" placeholder="____" autocomplete="off" aria-label="Số hợp đồng">-<input type="text" class="hd-inline-input hd-year-inp${fCls(s.signYear)}" data-hd-doc-field="signYear" value="${escapeHtml(s.signYear || '2026')}" placeholder="2026" maxlength="4" autocomplete="off" aria-label="Năm hợp đồng">/KD-TGDD/HĐMB
              </div>
              <div class="hd-doc-date-line">
                Hôm nay, ngày <input type="text" class="hd-inline-input hd-date-inp${fCls(s.signDay)}" data-hd-doc-field="signDay" value="${escapeHtml(s.signDay || '')}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Ngày ký"> / <input type="text" class="hd-inline-input hd-date-inp${fCls(s.signMonth)}" data-hd-doc-field="signMonth" value="${escapeHtml(s.signMonth || '')}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Tháng ký"> /<strong data-hd-sync="signYearText">${escapeHtml(s.signYear || '2026')}</strong> (“<strong>Ngày Ký</strong>”), chúng tôi gồm có:
              </div>

              <table class="hd-parties-table">
                <colgroup>
                  <col style="width: 24.5%;">
                  <col style="width: 2.5%;">
                  <col style="width: 73%;">
                </colgroup>
                <tbody>
                  <tr>
                    <td colspan="3" class="hd-party-head-cell">
                      <div class="hd-party-head-buyer">
                        <span>BÊN MUA (BÊN A):</span>
                        <input type="text" class="hd-inline-input${fCls(s.buyerName)}" data-hd-doc-field="buyerName" value="${escapeHtml(s.buyerName || '')}" placeholder="NHẬP TÊN BÊN MUA..." autocomplete="off" aria-label="Tên Bên Mua">
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Trụ sở đăng ký</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerAddr)}">
                      <textarea class="hd-inline-textarea" rows="1" data-hd-doc-field="buyerAddr" placeholder="Nhập địa chỉ trụ sở đăng ký Bên Mua...">${escapeHtml(s.buyerAddr || '')}</textarea>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Mã số thuế</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerTax)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerTax" value="${escapeHtml(s.buyerTax || '')}" placeholder="Nhập mã số thuế..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Điện thoại – Fax</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerPhone)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerPhone" value="${escapeHtml(s.buyerPhone || '')}" placeholder="Nhập điện thoại – Fax..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Số tài khoản</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerAccount)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerAccount" value="${escapeHtml(s.buyerAccount || '')}" placeholder="Nhập số tài khoản..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Tại ngân hàng</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerBank)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerBank" value="${escapeHtml(s.buyerBank || '')}" placeholder="Nhập tên ngân hàng..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Đại diện bởi</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${repFilledCls}" data-hd-rep-cell="1">
                      <div class="hd-buyer-rep-inline">
                        <select class="hd-rep-honorific" data-hd-doc-field="buyerRepHonorific" aria-label="Danh xưng">${honOpts}</select>
                        <input type="text" class="hd-inline-input hd-rep-name-inp" data-hd-doc-field="buyerRepName" value="${escapeHtml(s.buyerRepName || '')}" placeholder="Nhập họ tên người đại diện..." autocomplete="off">
                        <span>- Chức vụ :</span>
                        <input type="text" class="hd-inline-input hd-rep-role-inp" data-hd-doc-field="buyerRepRole" value="${escapeHtml(s.buyerRepRole || '')}" placeholder="Nhập chức vụ..." autocomplete="off">
                      </div>
                    </td>
                  </tr>
                  <tr class="hd-party-spacer"><td></td><td></td><td></td></tr>
                  <tr>
                    <td colspan="3" class="hd-party-head-cell">BÊN BÁN (BÊN B): &nbsp;${escapeHtml(HD_SELLER_DEFAULT.name)}</td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Trụ sở đăng ký</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.addr)}</td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Văn phòng điều hành</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.office)}</td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Mã số thuế</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.tax)}</td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Điện thoại – Fax</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.phone)}</td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Số tài khoản</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.account)}</td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Tại ngân hàng</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.bank)}</td>
                  </tr>
                  <tr class="hd-seller-rep-row">
                    <td class="hd-party-lbl">Đại diện bởi</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val">
                      <div class="hd-rep-normal">${escapeHtml(HD_SELLER_DEFAULT.repLine1)}</div>
                      <div class="hd-rep-bold">${escapeHtml(HD_SELLER_DEFAULT.repLine2)}</div>
                      <div class="hd-rep-normal">${escapeHtml(HD_SELLER_DEFAULT.repLine3)}</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <p class="hd-intro-p">Sau khi bàn bạc, hai bên thống nhất ký kết Hợp Đồng Mua Bán này (“<strong>Hợp Đồng</strong>”) với các điều khoản sau:</p>

              <div class="hd-art-heading"><u>ĐIỀU 1:</u> ĐỐI TƯỢNG HỢP ĐỒNG</div>
              <p class="hd-p">1.1 &nbsp;Bên B đồng ý bán và Bên A đồng ý mua sản phẩm của Bên B với chủng loại, tính năng kỹ thuật và giá cả cụ thể như sau (Sau đây gọi tắt là “<strong>Sản Phẩm</strong>”):</p>

              <table class="hd-prod-table">
                <colgroup>
                  <col style="width: 11%;">
                  <col style="width: 42%;">
                  <col style="width: 15.5%;">
                  <col style="width: 15%;">
                  <col style="width: 16.5%;">
                </colgroup>
                <thead>
                  <tr>
                    <th>STT/NO.</th>
                    <th>Mô tả hàng hóa</th>
                    <th>Số lượng</th>
                    <th>Đơn giá<br>(VND)</th>
                    <th>Thành tiền<br>(VND)</th>
                  </tr>
                </thead>
                <tbody>
                  ${prodRowsHtml}
                  <tr class="hd-sum-row">
                    <td colspan="4">Tổng tiền (chưa thuế) : <span data-hd-sum="preTax">${escapeHtml(preTaxTxt)}</span></td>
                    <td></td>
                  </tr>
                  <tr class="hd-sum-row">
                    <td colspan="4">Thuế giá trị gia tăng : <span data-hd-sum="vatAmount">${escapeHtml(vatTxt)}</span></td>
                    <td></td>
                  </tr>
                  <tr class="hd-sum-row">
                    <td colspan="4">Tổng tiền (đã bao gồm VAT) : <span data-hd-sum="totalInclVat">${escapeHtml(totalTxt)}</span></td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="hd-page-footer">
              <span>Pháp Chế_111124_TGDD_VN</span>
              <span class="hd-footer-page-num">1</span>
            </div>
          </div>
        </div>
      </div>`;

    const page2 = `
      <div class="hd-page-shell" data-hd-page-shell="2">
        <div class="hd-page-badge">Trang 2 / 3 — Điều 1.2 – 5.1 &amp; 2.2 Địa điểm giao hàng</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page" data-hd-page="2">
            <div class="hd-page-body">
              <div class="hd-words-line">
                <span>Tổng giá bằng chữ:</span>
                <textarea class="hd-inline-textarea${fCls(wordsVal)}" rows="1" data-hd-doc-field="amountWordsOverride" placeholder="Tự động đọc bằng chữ khi nhập đơn giá...">${escapeHtml(wordsVal)}</textarea>
              </div>

              ${buildHopDongStaticClausesPage2BeforeDeliveryHtml()}

              <div class="hd-delivery-line">
                <span class="hd-delivery-lbl">2.2 &nbsp;<strong>Địa điểm giao hàng:</strong></span>
                <div class="hd-delivery-wrap">
                  <textarea class="hd-inline-textarea${fCls(s.deliveryAddr)}" rows="1" data-hd-doc-field="deliveryAddr" placeholder="Nhập địa chỉ giao hàng (VD: Tại địa chỉ: 47, Bùi Thị Trường, Phường Tân Thành, Tỉnh Cà Mau, Việt Nam)">${escapeHtml(s.deliveryAddr || '')}</textarea>
                </div>
              </div>

              ${buildHopDongStaticClausesPage2AfterDeliveryHtml()}
            </div>

            <div class="hd-page-footer">
              <span>Pháp Chế_111124_TGDD_VN</span>
              <span class="hd-footer-page-num">2</span>
            </div>
          </div>
        </div>
      </div>`;

    const page3 = `
      <div class="hd-page-shell" data-hd-page-shell="3">
        <div class="hd-page-badge">Trang 3 / 3 — Điều 5.2 – 8 &amp; Ký tên hai bên</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page" data-hd-page="3">
            <div class="hd-page-body">
              ${buildHopDongStaticClausesPage3BeforeSigHtml()}

              <table class="hd-sig-table">
                <tbody>
                  <tr>
                    <td class="hd-sig-head-cell">Đại Diện Bên A</td>
                    <td class="hd-sig-head-cell">Đại Diện Bên B</td>
                  </tr>
                  <tr>
                    <td class="hd-sig-info-cell">
                      <div>Bởi: <span data-hd-sync="sigBuyerName">${sigBuyerNameHtml}</span></div>
                      <div>Tên: <span data-hd-sync="sigBuyerRepName">${sigBuyerRepHtml}</span></div>
                      <div>Chức vụ: <span data-hd-sync="sigBuyerRepRole">${sigBuyerRoleHtml}</span></div>
                    </td>
                    <td class="hd-sig-info-cell">
                      <div>Bởi: ${escapeHtml(HD_SELLER_DEFAULT.sigCompany)}</div>
                      <div>Tên: ${escapeHtml(HD_SELLER_DEFAULT.sigName)}</div>
                      <div>Chức vụ: ${escapeHtml(HD_SELLER_DEFAULT.sigRole)}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="hd-page-footer">
              <span>Pháp Chế_111124_TGDD_VN</span>
              <span class="hd-footer-page-num">3</span>
            </div>
          </div>
        </div>
      </div>`;

    return page1 + page2 + page3;
  }

  function buildHopDongPrintPagesHtml(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createHopDongRow('01')];
    const sum = computeHopDongSummary(s);
    const wordsVal = isTthhValueFilled(s.amountWordsOverride) ? s.amountWordsOverride : sum.words;
    const preTaxTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
    const vatTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
    const totalTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const noStr = isTthhValueFilled(s.contractNo) ? `<strong>${escapeHtml(s.contractNo.trim())}</strong>` : '____';
    const dayStr = isTthhValueFilled(s.signDay) ? `<strong>${escapeHtml(s.signDay.trim())}</strong>` : '___';
    const monthStr = isTthhValueFilled(s.signMonth) ? `<strong>${escapeHtml(s.signMonth.trim())}</strong>` : '___';
    const repPrint = getHopDongBuyerRepPrintText(s);

    const prodRowsHtml = rows.map(r => {
      const amtDisp = getHopDongRowAmountDisplay(r);
      const hasAny = isTthhValueFilled(r.stt) || isTthhValueFilled(r.desc) || isTthhValueFilled(r.qty) || isTthhValueFilled(r.unitPrice) || isTthhValueFilled(amtDisp);
      return `
        <tr class="hd-p-row${hasAny ? '' : ' is-blank'}">
          <td>${escapeHtml(r.stt || '') || '&nbsp;'}</td>
          <td>${escapeTthhMultiline(r.desc || '') || '&nbsp;'}</td>
          <td>${escapeHtml(r.qty || '') || '&nbsp;'}</td>
          <td>${escapeHtml(r.unitPrice || '') || '&nbsp;'}</td>
          <td>${escapeHtml(amtDisp || '') || '&nbsp;'}</td>
        </tr>`;
    }).join('');

    const page1 = `
      <div class="hd-a4-page" data-hd-print-page="1">
        <div class="hd-page-body">
          <div class="hd-doc-title">HỢP ĐỒNG MUA BÁN</div>
          <div class="hd-doc-no">Số./No.: ${noStr}-<strong>${escapeHtml(yearStr)}</strong>/KD-TGDD/HĐMB</div>
          <div class="hd-doc-date-line">Hôm nay, ngày ${dayStr} / ${monthStr} /<strong>${escapeHtml(yearStr)}</strong> (“<strong>Ngày Ký</strong>”), chúng tôi gồm có:</div>

          <table class="hd-parties-table">
            <colgroup>
              <col style="width: 24.5%;">
              <col style="width: 2.5%;">
              <col style="width: 73%;">
            </colgroup>
            <tbody>
              <tr>
                <td colspan="3" class="hd-party-head-cell"><u>BÊN MUA (BÊN A): ${escapeHtml(String(s.buyerName || '').toUpperCase())}</u></td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Trụ sở đăng ký</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeTthhMultiline(s.buyerAddr || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Mã số thuế</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerTax || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Điện thoại – Fax</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerPhone || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Số tài khoản</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerAccount || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Tại ngân hàng</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerBank || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Đại diện bởi</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(repPrint) || '&nbsp;'}</td>
              </tr>
              <tr class="hd-party-spacer"><td></td><td></td><td></td></tr>
              <tr>
                <td colspan="3" class="hd-party-head-cell">BÊN BÁN (BÊN B): &nbsp;${escapeHtml(HD_SELLER_DEFAULT.name)}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Trụ sở đăng ký</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.addr)}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Văn phòng điều hành</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.office)}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Mã số thuế</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.tax)}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Điện thoại – Fax</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.phone)}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Số tài khoản</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.account)}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Tại ngân hàng</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(HD_SELLER_DEFAULT.bank)}</td>
              </tr>
              <tr class="hd-seller-rep-row">
                <td class="hd-party-lbl">Đại diện bởi</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">
                  <div class="hd-rep-normal">${escapeHtml(HD_SELLER_DEFAULT.repLine1)}</div>
                  <div class="hd-rep-bold">${escapeHtml(HD_SELLER_DEFAULT.repLine2)}</div>
                  <div class="hd-rep-normal">${escapeHtml(HD_SELLER_DEFAULT.repLine3)}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <p class="hd-intro-p">Sau khi bàn bạc, hai bên thống nhất ký kết Hợp Đồng Mua Bán này (“<strong>Hợp Đồng</strong>”) với các điều khoản sau:</p>

          <div class="hd-art-heading"><u>ĐIỀU 1:</u> ĐỐI TƯỢNG HỢP ĐỒNG</div>
          <p class="hd-p">1.1 &nbsp;Bên B đồng ý bán và Bên A đồng ý mua sản phẩm của Bên B với chủng loại, tính năng kỹ thuật và giá cả cụ thể như sau (Sau đây gọi tắt là “<strong>Sản Phẩm</strong>”):</p>

          <table class="hd-prod-table">
            <colgroup>
              <col style="width: 11%;">
              <col style="width: 42%;">
              <col style="width: 15.5%;">
              <col style="width: 15%;">
              <col style="width: 16.5%;">
            </colgroup>
            <thead>
              <tr>
                <th>STT/NO.</th>
                <th>Mô tả hàng hóa</th>
                <th>Số lượng</th>
                <th>Đơn giá<br>(VND)</th>
                <th>Thành tiền<br>(VND)</th>
              </tr>
            </thead>
            <tbody>
              ${prodRowsHtml}
              <tr class="hd-sum-row">
                <td colspan="4">Tổng tiền (chưa thuế) : ${escapeHtml(preTaxTxt)}</td>
                <td></td>
              </tr>
              <tr class="hd-sum-row">
                <td colspan="4">Thuế giá trị gia tăng : ${escapeHtml(vatTxt)}</td>
                <td></td>
              </tr>
              <tr class="hd-sum-row">
                <td colspan="4">Tổng tiền (đã bao gồm VAT) : ${escapeHtml(totalTxt)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="hd-page-footer">
          <span>Pháp Chế_111124_TGDD_VN</span>
          <span class="hd-footer-page-num">1</span>
        </div>
      </div>`;

    const page2 = `
      <div class="hd-a4-page" data-hd-print-page="2">
        <div class="hd-page-body">
          <div class="hd-p-words"><u>Tổng giá bằng chữ: ${escapeTthhMultiline(wordsVal || '')}</u></div>
          ${buildHopDongStaticClausesPage2BeforeDeliveryHtml()}
          <p class="hd-p">2.2 &nbsp;<strong>Địa điểm giao hàng:</strong> <strong>${escapeTthhMultiline(s.deliveryAddr || '')}</strong></p>
          ${buildHopDongStaticClausesPage2AfterDeliveryHtml()}
        </div>
        <div class="hd-page-footer">
          <span>Pháp Chế_111124_TGDD_VN</span>
          <span class="hd-footer-page-num">2</span>
        </div>
      </div>`;

    const page3 = `
      <div class="hd-a4-page" data-hd-print-page="3">
        <div class="hd-page-body">
          ${buildHopDongStaticClausesPage3BeforeSigHtml()}
          <table class="hd-sig-table">
            <tbody>
              <tr>
                <td class="hd-sig-head-cell">Đại Diện Bên A</td>
                <td class="hd-sig-head-cell">Đại Diện Bên B</td>
              </tr>
              <tr>
                <td class="hd-sig-info-cell">
                  <div>Bởi: ${escapeHtml(String(s.buyerName || '').toUpperCase())}</div>
                  <div>Tên: ${escapeHtml(String(s.buyerRepName || '').toUpperCase())}</div>
                  <div>Chức vụ: ${escapeHtml(String(s.buyerRepRole || '').toUpperCase())}</div>
                </td>
                <td class="hd-sig-info-cell">
                  <div>Bởi: ${escapeHtml(HD_SELLER_DEFAULT.sigCompany)}</div>
                  <div>Tên: ${escapeHtml(HD_SELLER_DEFAULT.sigName)}</div>
                  <div>Chức vụ: ${escapeHtml(HD_SELLER_DEFAULT.sigRole)}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="hd-page-footer">
          <span>Pháp Chế_111124_TGDD_VN</span>
          <span class="hd-footer-page-num">3</span>
        </div>
      </div>`;

    return page1 + page2 + page3;
  }

  function buildHopDongPrintStyleCss(forPdfCapture) {
    return `
    ${forPdfCapture ? '' : '@page { size: A4 portrait; margin: 0; }'}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: 'Times New Roman', Times, Georgia, serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .hd-a4-page {
      width: 210mm;
      min-height: 297mm;
      padding: 13mm 15mm 11mm 15mm;
      background: #ffffff;
      color: #000000;
      font-family: 'Times New Roman', Times, Georgia, serif;
      font-size: 10.6pt;
      line-height: 1.34;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
    }
    .hd-a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .hd-page-body { flex: 1 1 auto; }
    .hd-page-footer {
      margin-top: auto;
      padding-top: 2mm;
      border-top: 0.75pt solid #9ca3af;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8.8pt;
      color: #6b7280;
    }
    .hd-footer-page-num { padding-right: 28%; }
    .hd-doc-title { text-align: center; font-size: 13.8pt; font-weight: 700; letter-spacing: 0.02em; margin: 0; line-height: 1.2; }
    .hd-doc-no { text-align: center; font-size: 10.4pt; margin: 1mm 0 3.2mm 0; line-height: 1.25; }
    .hd-doc-date-line { font-size: 10.5pt; margin: 0 0 1.8mm 0; line-height: 1.3; }
    .hd-parties-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 2.8mm; font-size: 10.2pt; line-height: 1.28; }
    .hd-parties-table th, .hd-parties-table td { border: 1pt solid #000000; padding: 0.9mm 1.5mm; vertical-align: top; word-break: break-word; }
    .hd-party-head-cell { font-weight: 700; padding: 1mm 1.5mm !important; }
    .hd-party-lbl { font-weight: 700; }
    .hd-party-colon { text-align: center; font-weight: 700; padding-left: 0.4mm !important; padding-right: 0.4mm !important; }
    .hd-party-val { font-weight: 700; }
    .hd-seller-rep-row td { vertical-align: middle; }
    .hd-rep-normal { font-weight: 400; }
    .hd-rep-bold { font-weight: 700; }
    .hd-party-spacer td { height: 4.5mm; padding: 0 !important; }
    .hd-intro-p { margin: 0 0 2.4mm 0; font-size: 10.4pt; text-align: justify; }
    .hd-art-heading { font-size: 10.6pt; font-weight: 700; margin: 2.6mm 0 1.2mm 0; line-height: 1.28; }
    .hd-p { margin: 0 0 1.7mm 0; text-align: justify; font-size: 10.4pt; line-height: 1.33; }
    .hd-sub-list { margin: 0 0 1.6mm 0; padding: 0; list-style: none; }
    .hd-sub-list li { display: flex; align-items: flex-start; gap: 3mm; margin-bottom: 1.2mm; text-align: justify; font-size: 10.4pt; line-height: 1.33; }
    .hd-sub-list.is-bank-list { padding-left: 14mm; }
    .hd-sub-list.is-bank-list li { gap: 2.5mm; margin-bottom: 0.7mm; }
    .hd-sub-bullet { flex: 0 0 auto; min-width: 5.5mm; }
    .hd-sub-list.is-bank-list .hd-sub-bullet { min-width: 3.5mm; }
    .hd-prod-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 1.6mm; margin-bottom: 1.5mm; font-size: 10.2pt; line-height: 1.26; }
    .hd-prod-table th, .hd-prod-table td { border: 1pt solid #000000; padding: 1.1mm 1.4mm; vertical-align: top; word-break: break-word; font-weight: 700; }
    .hd-prod-table th { text-align: left; }
    .hd-p-row.is-blank td { height: 6.4mm; }
    .hd-sum-row td { font-weight: 700; padding: 1mm 1.5mm !important; }
    .hd-p-words { margin: 0 0 2.4mm 0; color: #dc2626; font-weight: 700; font-size: 10.6pt; }
    .hd-sig-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 6mm; page-break-inside: avoid; break-inside: avoid; }
    .hd-sig-table td { width: 50%; vertical-align: top; padding: 2mm 2.2mm; border: none; }
    .hd-sig-head-cell { text-align: center; font-weight: 700; font-size: 10.6pt; height: 42mm; }
    .hd-sig-info-cell { font-weight: 700; font-size: 10.3pt; line-height: 1.38; }
    .bbnt-a4-page { padding: 18mm 17mm 16mm 17mm; font-size: 11pt; line-height: 1.38; }
    .bbnt-title { text-align: center; font-size: 13.6pt; font-weight: 700; letter-spacing: 0.015em; margin: 0; line-height: 1.25; }
    .bbnt-doc-no { text-align: center; font-size: 11pt; margin: 1.4mm 0 5.5mm 0; line-height: 1.3; }
    .bbnt-meta-list { margin: 0 0 4.5mm 0; padding-left: 7mm; list-style: none; }
    .bbnt-meta-list li { display: flex; align-items: baseline; gap: 4.5mm; margin-bottom: 1.2mm; font-size: 10.8pt; }
    .bbnt-meta-date { font-style: italic; }
    .bbnt-info-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4.2mm; font-size: 10.8pt; line-height: 1.34; }
    .bbnt-info-table td { border: none; padding: 1.1mm 1.5mm; vertical-align: top; word-break: break-word; }
    .bbnt-info-lbl { font-weight: 700; }
    .bbnt-info-colon { text-align: center; padding-left: 0.4mm !important; padding-right: 0.4mm !important; }
    .bbnt-info-val { font-weight: 400; }
    .bbnt-info-val.is-bold { font-weight: 700; }
    .bbnt-intro-p { margin: 0 0 3.2mm 0; font-size: 10.8pt; }
    .bbnt-prod-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4.5mm; font-size: 10.8pt; line-height: 1.32; }
    .bbnt-prod-table th, .bbnt-prod-table td { border: 1.1pt solid #000000; padding: 1.5mm 2mm; vertical-align: middle; word-break: break-word; }
    .bbnt-prod-table th { font-weight: 700; text-align: center; }
    .bbnt-prod-table td { font-weight: 700; }
    .bbnt-col-stt { text-align: center; }
    .bbnt-col-desc { text-align: left; }
    .bbnt-col-qty { text-align: center; }
    .bbnt-confirm-p { margin: 0 0 2.5mm 0; font-size: 10.8pt; text-align: justify; line-height: 1.38; }
    .bbnt-sig-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 7mm; page-break-inside: avoid; break-inside: avoid; }
    .bbnt-sig-table td { width: 50%; text-align: center; vertical-align: top; padding: 1.5mm 2mm; border: none; }
    .bbnt-sig-head { font-weight: 700; font-size: 11pt; }
    .bbnt-sig-space { height: 30mm; }
    .bbnt-sig-name { font-weight: 700; font-size: 11pt; }
    .bbtl-intro-p { margin: 0 0 2.4mm 0; padding-left: 7mm; font-size: 10.8pt; }
    .bbtl-art-p { margin: 0 0 1.4mm 0; font-size: 10.8pt; }
    .bbtl-sub-list { margin: 0 0 2.6mm 0; padding-left: 5mm; list-style: none; }
    .bbtl-sub-list li { display: flex; align-items: baseline; gap: 5.5mm; margin-bottom: 1.2mm; font-size: 10.8pt; line-height: 1.36; }
    .bbtl-sub-num { flex: 0 0 auto; min-width: 6.5mm; }
    .tyctt-a4-page { padding: 15mm 16mm 16mm 16mm; font-size: 11pt; line-height: 1.4; }
    .tyctt-hdr-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 8mm; }
    .tyctt-hdr-table td { border: none; padding: 0.9mm 1.5mm; vertical-align: middle; }
    .tyctt-logo-cell { width: 36%; padding: 0.5mm 1.2mm !important; vertical-align: top !important; }
    .tyctt-logo-img { width: 100%; height: auto; display: block; }
    .tyctt-co-name { font-weight: 700; font-size: 9.8pt; color: #000000; letter-spacing: 0.01em; }
    .tyctt-hdr-lbl { width: 11%; font-size: 10.2pt; color: #000000; white-space: nowrap; vertical-align: top !important; }
    .tyctt-hdr-addr { font-weight: 700; font-size: 10.2pt; text-align: center; line-height: 1.32; }
    .tyctt-hdr-tel { font-size: 10.2pt; }
    .tyctt-date-right { text-align: right; color: #c81e1e; font-weight: 700; font-size: 10.8pt; margin: 0 0 3.2mm 0; }
    .tyctt-title { text-align: center; font-size: 14pt; font-weight: 700; color: #000000; letter-spacing: 0.015em; margin: 0 0 5.5mm 0; }
    .tyctt-red { color: #c81e1e; }
    .tyctt-recip-p { margin: 0 0 1.2mm 0; font-size: 10.8pt; line-height: 1.36; }
    .tyctt-amount-p { margin: 5.5mm 0 2.5mm 0; font-size: 11.2pt; font-weight: 700; }
    .tyctt-words-p { margin: 0 0 8mm 0; padding-left: 2.5mm; font-size: 10.8pt; font-weight: 700; text-decoration: underline; }
    .tyctt-bank-intro { margin: 0 0 3.5mm 0; font-size: 10.8pt; }
    .tyctt-bank-list { margin: 0 0 5.5mm 0; padding-left: 5mm; list-style: none; }
    .tyctt-bank-list li { display: flex; align-items: baseline; gap: 3mm; margin-bottom: 1.8mm; font-size: 10.8pt; }
    .tyctt-chk { flex: 0 0 auto; font-weight: 700; font-size: 10.5pt; }
    .tyctt-bank-lbl { display: inline-block; min-width: 28mm; }
    .tyctt-deadline-p { margin: 0 0 4mm 0; font-size: 10.8pt; }
    .tyctt-closing-p { margin: 0 0 8mm 0; font-size: 10.8pt; }
    .tyctt-sig-company { margin: 0; padding-left: 36%; font-weight: 700; font-size: 10.8pt; color: #000000; }
    `;
  }

  function getHopDongFilledProductRows(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) ? s.rows : [];
    const filled = [];
    rows.forEach(r => {
      if (!r || typeof r !== 'object') return;
      const hasAny = isTthhValueFilled(r.desc) || isTthhValueFilled(r.qty) || isTthhValueFilled(r.unitPrice) || isTthhValueFilled(r.amountOverride);
      if (!hasAny) return;
      const idx = filled.length + 1;
      const sttFallback = idx < 10 ? `0${idx}` : String(idx);
      filled.push({
        stt: isTthhValueFilled(r.stt) ? String(r.stt).trim() : sttFallback,
        desc: String(r.desc || '').trim(),
        qty: String(r.qty || '').trim()
      });
    });
    return filled;
  }

  function formatHopDongTitleCase(val) {
    const str = String(val == null ? '' : val).trim().replace(/\s+/g, ' ');
    if (!str) return '';
    const lower = str.normalize('NFC').toLocaleLowerCase('vi-VN');
    try {
      return lower.replace(/(^|[\s\-\/(\[])(\p{L})/gu, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
    } catch (e) {
      return lower.replace(/(^|[\s\-\/(\[])([^\s\-\/(\[])/g, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
    }
  }

  function getBbntDerivedValues(st) {
    const s = st || hdState;
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const noClean = String(s.contractNo || '').trim();
    const dayClean = String(s.signDay || '').trim();
    const monthClean = String(s.signMonth || '').trim();
    return {
      noClean,
      dayClean,
      monthClean,
      yearStr,
      docNoHtml: noClean
        ? `Số: <strong>${escapeHtml(noClean)}</strong> - <strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/BBTL`
        : `Số: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - <strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/BBTL`,
      docNoText: noClean
        ? `Số: ${noClean} - ${yearStr} /KD-ĐMX/BBTL`
        : `Số:         - ${yearStr} /KD-ĐMX/BBTL`,
      refContractHtml: noClean
        ? `Căn cứ Hợp đồng số <strong>${escapeHtml(noClean)}</strong>-<strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/HĐMB`
        : `Căn cứ Hợp đồng số &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/HĐMB`,
      refContractText: noClean
        ? `Căn cứ Hợp đồng số ${noClean}-${yearStr} /KD-ĐMX/HĐMB`
        : `Căn cứ Hợp đồng số           ${yearStr} /KD-ĐMX/HĐMB`,
      dateHtml: `Hôm nay ngày ${dayClean ? `<strong>${escapeHtml(dayClean)}</strong>` : '.....'} tháng ${monthClean ? `<strong>${escapeHtml(monthClean)}</strong>` : '.....'} năm <strong>${escapeHtml(yearStr)}</strong>`,
      dateText: `Hôm nay ngày ${dayClean || '.....'} tháng ${monthClean || '.....'} năm ${yearStr}`,
      buyerName: String(s.buyerName || '').trim().toUpperCase(),
      buyerAddr: String(s.buyerAddr || '').trim(),
      buyerTax: String(s.buyerTax || '').trim(),
      buyerRepName: formatHopDongTitleCase(s.buyerRepName),
      buyerRepRole: String(s.buyerRepRole || '').trim(),
      sellerRepShort: 'Đỗ Thị Thái Thanh',
      sellerRoleShort: 'Giám Đốc Bán Hàng',
      products: getHopDongFilledProductRows(s)
    };
  }

  function buildBbntFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `BBNT_${slug}` : 'BBNT';
  }

  function buildBbntDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `BBNT_${cleaned}.docx` : 'BBNT.docx';
  }

  function buildBbntInnerHtml(st, isPrint) {
    const d = getBbntDerivedValues(st);
    const showVal = (val, ph, syncKey, multiline) => {
      const hasVal = isTthhValueFilled(val);
      const rendered = hasVal
        ? (multiline ? escapeTthhMultiline(val) : escapeHtml(val))
        : (isPrint ? '&nbsp;' : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`);
      return isPrint ? rendered : `<span data-bbnt-sync="${syncKey}">${rendered}</span>`;
    };

    const prodList = d.products.length ? d.products : [{ stt: isPrint ? '' : '01', desc: '', qty: '' }];
    const prodRowsHtml = prodList.map((p, idx) => {
      const sttCell = isTthhValueFilled(p.stt) ? escapeHtml(p.stt) : '&nbsp;';
      const descCell = isTthhValueFilled(p.desc)
        ? escapeTthhMultiline(p.desc)
        : (isPrint ? '&nbsp;' : (idx === 0 ? '<span class="hd-sig-sync-placeholder">(Tự đồng bộ sản phẩm từ mục Điều 1.1 Hợp Đồng)</span>' : '&nbsp;'));
      const qtyCell = isTthhValueFilled(p.qty) ? escapeHtml(p.qty) : '&nbsp;';
      return `
        <tr>
          <td class="bbnt-col-stt">${sttCell}</td>
          <td class="bbnt-col-desc">${descCell}</td>
          <td class="bbnt-col-qty">${qtyCell}</td>
        </tr>`;
    }).join('');

    return `
      <div class="hd-page-body">
        <div class="bbnt-title">BIÊN BẢN NGHIỆM THU, GIAO NHẬN HÀNG HÓA</div>
        <div class="bbnt-doc-no"${isPrint ? '' : ' data-bbnt-sync="docNo"'}>${d.docNoHtml}</div>

        <ul class="bbnt-meta-list">
          <li><span>-</span><span${isPrint ? '' : ' data-bbnt-sync="refContract"'}>${d.refContractHtml}</span></li>
          <li><span>-</span><span class="bbnt-meta-date"${isPrint ? '' : ' data-bbnt-sync="dateLine"'}>${d.dateHtml}</span></li>
        </ul>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN MUA (BÊN A)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', 'buyerName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Địa chỉ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', 'buyerAddr', true)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerTax, '(Đồng bộ Mã số thuế)', 'buyerTax', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepName, '(Đồng bộ Đại diện bởi)', 'buyerRepName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepRole, '(Đồng bộ Chức vụ)', 'buyerRepRole', false)}</td>
            </tr>
          </tbody>
        </table>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN BÁN (BÊN B)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(HD_SELLER_DEFAULT.name)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Trụ sở đăng ký</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(HD_SELLER_DEFAULT.addr)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Siêu thị bán hàng</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(HD_SELLER_DEFAULT.office)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(HD_SELLER_DEFAULT.tax)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRoleShort)}</td>
            </tr>
          </tbody>
        </table>

        <p class="bbnt-intro-p">Tiến hành bàn giao hàng hóa, sản phẩm/Dịch vụ như sau : Bên B giao cho bên A</p>

        <table class="bbnt-prod-table">
          <colgroup>
            <col style="width: 11%;">
            <col style="width: 73%;">
            <col style="width: 16%;">
          </colgroup>
          <thead>
            <tr>
              <th>STT</th>
              <th>Mô Tả Hàng Hóa</th>
              <th>Số Lượng</th>
            </tr>
          </thead>
          <tbody>
            ${prodRowsHtml}
          </tbody>
        </table>

        <p class="bbnt-confirm-p">Hai bên xác nhận số hàng hóa, sản phẩm trên đã được giao nhận đầy đủ và đúng theo yêu cầu và sẽ lập biên bản thanh lý hợp đồng này sau khi biên bản giao nhận được lập.</p>
        <p class="bbnt-confirm-p">Biên bản được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.</p>

        <table class="bbnt-sig-table">
          <tbody>
            <tr>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN A</td>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN B</td>
            </tr>
            <tr>
              <td class="bbnt-sig-space"></td>
              <td class="bbnt-sig-space"></td>
            </tr>
            <tr>
              <td class="bbnt-sig-name">${showVal(d.buyerRepName, '(Đồng bộ Đại diện Bên A)', 'sigBuyerRep', false)}</td>
              <td class="bbnt-sig-name">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  function buildBbntEditorHtml(st) {
    return `
      <div class="hd-page-shell" data-hd-page-shell="bbnt">
        <div class="hd-page-badge">Biên Bản Nghiệm Thu, Giao Nhận Hàng Hóa (1 trang — tự đồng bộ với Hợp Đồng)</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page bbnt-a4-page" data-hd-page="bbnt">
            ${buildBbntInnerHtml(st, false)}
          </div>
        </div>
      </div>`;
  }

  function buildBbntPrintHtml(st) {
    return `<div class="hd-a4-page bbnt-a4-page" data-hd-print-page="bbnt">${buildBbntInnerHtml(st, true)}</div>`;
  }

  function buildBbntDocxUint8Array(st) {
    const d = getBbntDerivedValues(st);
    const prodList = d.products.length ? d.products : [{ stt: '', desc: '', qty: '' }];

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 22;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      const before = typeof o.before === 'number' ? o.before : 0;
      const after = typeof o.after === 'number' ? o.after : 60;
      const line = typeof o.line === 'number' ? o.line : 276;
      pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('', { after: 0 })}</w:tc>`;
    };

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const tblBordersSolid = `
      <w:tblBorders>
        <w:top w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="8" w:space="0" w:color="000000"/>
      </w:tblBorders>`;

    const infoRow = (label, value, opts) => {
      const o = opts || {};
      const lblP = wPara(wRun(label, { sz: 22, b: true, u: !!o.uLabel }), { before: 0, after: 0, line: 260 });
      const colP = wPara(wRun(':', { sz: 22 }), { before: 0, after: 0, line: 260, jc: 'center' });
      const valP = wPara(wRun(value || '', { sz: 22, b: !!o.bVal }), { before: 0, after: 0, line: 260 });
      return `<w:tr>${wCell(lblP, 2380)}${wCell(colP, 300)}${wCell(valP, 7286)}</w:tr>`;
    };

    const buyerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN MUA (BÊN A)', d.buyerName, { uLabel: true, bVal: true })}
        ${infoRow('Địa chỉ', d.buyerAddr, { bVal: true })}
        ${infoRow('Mã số thuế', d.buyerTax, { bVal: true })}
        ${infoRow('Đại diện bởi', d.buyerRepName, { bVal: true })}
        ${infoRow('Chức Vụ', d.buyerRepRole, { bVal: true })}
      </w:tbl>`;

    const sellerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN BÁN (BÊN B)', HD_SELLER_DEFAULT.name, { uLabel: true, bVal: true })}
        ${infoRow('Trụ sở đăng ký', HD_SELLER_DEFAULT.addr)}
        ${infoRow('Siêu thị bán hàng', HD_SELLER_DEFAULT.office)}
        ${infoRow('Mã số thuế', HD_SELLER_DEFAULT.tax)}
        ${infoRow('Đại diện bởi', d.sellerRepShort, { bVal: true })}
        ${infoRow('Chức Vụ', d.sellerRoleShort, { bVal: true })}
      </w:tbl>`;

    const prodRowsXml = prodList.map(p => (
      `<w:tr><w:trPr><w:trHeight w:val="380" w:hRule="atLeast"/></w:trPr>` +
      wCell(wPara(wRun(p.stt || '', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1100, { vAlign: 'center' }) +
      wCell(wPara(wRun(p.desc || '', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'left' }), 7266, { vAlign: 'center' }) +
      wCell(wPara(wRun(p.qty || '', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1600, { vAlign: 'center' }) +
      '</w:tr>'
    )).join('');

    const prodTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersSolid}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="75" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="75" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="1100"/><w:gridCol w:w="7266"/><w:gridCol w:w="1600"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(wRun('STT', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1100, { vAlign: 'center' })}
          ${wCell(wPara(wRun('Mô Tả Hàng Hóa', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 7266, { vAlign: 'center' })}
          ${wCell(wPara(wRun('Số Lượng', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1600, { vAlign: 'center' })}
        </w:tr>
        ${prodRowsXml}
      </w:tbl>`;

    const sigTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="4983"/><w:gridCol w:w="4983"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN A', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN B', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
        <w:tr>
          <w:trPr><w:trHeight w:val="1850" w:hRule="atLeast"/></w:trPr>
          ${wCell(wPara('', { after: 0 }), 4983)}
          ${wCell(wPara('', { after: 0 }), 4983)}
        </w:tr>
        <w:tr>
          ${wCell(wPara(wRun(d.buyerRepName || '', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun(d.sellerRepShort, { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
      </w:tbl>`;

    const docNoRuns = d.noClean
      ? [wRun('Số: ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun(' - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })]
      : [wRun('Số:         - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })];
    const refContractRuns = d.noClean
      ? [wRun('-    Căn cứ Hợp đồng số ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun('-', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })]
      : [wRun('-    Căn cứ Hợp đồng số           ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })];
    const dateLineRuns = [
      wRun('-    ', { sz: 22 }),
      wRun('Hôm nay ngày ', { sz: 22, i: true }),
      wRun(d.dayClean || '.....', { sz: 22, i: true, b: !!d.dayClean }),
      wRun(' tháng ', { sz: 22, i: true }),
      wRun(d.monthClean || '.....', { sz: 22, i: true, b: !!d.monthClean }),
      wRun(' năm ', { sz: 22, i: true }),
      wRun(d.yearStr, { sz: 22, i: true, b: true })
    ];

    const bodyParts = [
      wPara(wRun('BIÊN BẢN NGHIỆM THU, GIAO NHẬN HÀNG HÓA', { sz: 27, b: true }), { before: 0, after: 45, line: 260, jc: 'center' }),
      wPara(docNoRuns, { before: 0, after: 220, line: 260, jc: 'center' }),
      wPara(refContractRuns, { before: 0, after: 55, left: 420 }),
      wPara(dateLineRuns, { before: 0, after: 180, left: 420 }),
      buyerTbl,
      wPara('', { before: 0, after: 100, line: 120 }),
      sellerTbl,
      wPara(wRun('Tiến hành bàn giao hàng hóa, sản phẩm/Dịch vụ như sau : Bên B giao cho bên A', { sz: 22 }), { before: 120, after: 130 }),
      prodTbl,
      wPara(wRun('Hai bên xác nhận số hàng hóa, sản phẩm trên đã được giao nhận đầy đủ và đúng theo yêu cầu và sẽ lập biên bản thanh lý hợp đồng này sau khi biên bản giao nhận được lập.', { sz: 22 }), { before: 160, after: 100, jc: 'both' }),
      wPara(wRun('Biên bản được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.', { sz: 22 }), { before: 0, after: 260 }),
      sigTbl
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1020" w:right="970" w:bottom="900" w:left="970" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    return buildStoreZipBytes([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  }

  function getBbtlDerivedValues(st) {
    const s = st || hdState;
    const base = getBbntDerivedValues(s);
    const sum = computeHopDongSummary(s);
    const dayClean = String(s.signDay || '').trim();
    const monthClean = String(s.signMonth || '').trim();
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const handOverDate = (dayClean && monthClean) ? `${dayClean}/${monthClean}/${yearStr}` : '';
    const totalMoneyText = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';
    return Object.assign({}, base, {
      handOverDate,
      totalMoneyText
    });
  }

  function buildBbtlFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `BBTL_${slug}` : 'BBTL';
  }

  function buildBbtlDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `BBTL_${cleaned}.docx` : 'BBTL.docx';
  }

  function buildBbtlInnerHtml(st, isPrint) {
    const d = getBbtlDerivedValues(st);
    const showVal = (val, ph, syncKey, multiline) => {
      const hasVal = isTthhValueFilled(val);
      const rendered = hasVal
        ? (multiline ? escapeTthhMultiline(val) : escapeHtml(val))
        : (isPrint ? '&nbsp;' : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`);
      return isPrint ? rendered : `<span data-bbnt-sync="${syncKey}">${rendered}</span>`;
    };
    const handOverSpan = isPrint
      ? (d.handOverDate ? ` <strong>${escapeHtml(d.handOverDate)}</strong>` : '')
      : ` <strong data-bbnt-sync="handOverDate">${d.handOverDate ? escapeHtml(d.handOverDate) : ''}</strong>`;
    const totalValHtml = showVal(d.totalMoneyText, '(Đồng bộ Tổng tiền từ Hợp Đồng)', 'totalMoney', false);

    return `
      <div class="hd-page-body">
        <div class="bbnt-title">BIÊN BẢN THANH LÝ HỢP ĐỒNG</div>
        <div class="bbnt-doc-no"${isPrint ? '' : ' data-bbnt-sync="docNo"'}>${d.docNoHtml}</div>

        <ul class="bbnt-meta-list">
          <li><span>-</span><span${isPrint ? '' : ' data-bbnt-sync="refContract"'}>${d.refContractHtml}</span></li>
          <li><span>-</span><span>Căn cứ Biên bản giao nhận hàng hóa, sản phẩm/dịch vụ ngày:${handOverSpan}</span></li>
          <li><span>-</span><span class="bbnt-meta-date"${isPrint ? '' : ' data-bbnt-sync="dateLine"'}>${d.dateHtml}</span></li>
        </ul>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN MUA (BÊN A)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', 'buyerName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Trụ sở đăng ký</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', 'buyerAddr', true)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerTax, '(Đồng bộ Mã số thuế)', 'buyerTax', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepName, '(Đồng bộ Đại diện bởi)', 'buyerRepName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepRole, '(Đồng bộ Chức vụ)', 'buyerRepRole', false)}</td>
            </tr>
          </tbody>
        </table>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN BÁN (BÊN B)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(HD_SELLER_DEFAULT.name)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Trụ sở đăng ký</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(HD_SELLER_DEFAULT.addr)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Siêu thị bán hàng</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(HD_SELLER_DEFAULT.office)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(HD_SELLER_DEFAULT.tax)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRoleShort)}</td>
            </tr>
          </tbody>
        </table>

        <p class="bbtl-intro-p">Hai bên thống nhất thỏa thuận nội dung thanh lý hợp đồng như sau:</p>

        <p class="bbtl-art-p"><strong>Điều 1:</strong> Nội dung giao dịch</p>
        <ul class="bbtl-sub-list">
          <li><span class="bbtl-sub-num">1.1</span><span>Chất lượng và Quy cách hàng hóa, sản phẩm : đảm bảo đạt yêu cầu</span></li>
          <li><span class="bbtl-sub-num">1.2</span><span>Bên A đã nhận hóa đơn do bên B xuất theo quy định</span></li>
        </ul>

        <p class="bbtl-art-p"><strong>Điều 2:</strong> Giá trị thanh lý :</p>
        <ul class="bbtl-sub-list">
          <li><span class="bbtl-sub-num">2.1</span><span>Tổng giá trị thanh lý : <strong>${totalValHtml}</strong></span></li>
          <li><span class="bbtl-sub-num">2.2</span><span>Thời gian thanh toán : Trước khi bên B giao hàng</span></li>
        </ul>

        <p class="bbnt-confirm-p">Thanh lý hợp đồng này được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.</p>

        <table class="bbnt-sig-table">
          <tbody>
            <tr>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN A</td>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN B</td>
            </tr>
            <tr>
              <td class="bbnt-sig-space"></td>
              <td class="bbnt-sig-space"></td>
            </tr>
            <tr>
              <td class="bbnt-sig-name">${showVal(d.buyerRepName, '(Đồng bộ Đại diện Bên A)', 'sigBuyerRep', false)}</td>
              <td class="bbnt-sig-name">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  function buildBbtlEditorHtml(st) {
    return `
      <div class="hd-page-shell" data-hd-page-shell="bbtl">
        <div class="hd-page-badge">Biên Bản Thanh Lý Hợp Đồng (1 trang — tự đồng bộ với Hợp Đồng)</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page bbnt-a4-page" data-hd-page="bbtl">
            ${buildBbtlInnerHtml(st, false)}
          </div>
        </div>
      </div>`;
  }

  function buildBbtlPrintHtml(st) {
    return `<div class="hd-a4-page bbnt-a4-page" data-hd-print-page="bbtl">${buildBbtlInnerHtml(st, true)}</div>`;
  }

  function buildBbtlDocxUint8Array(st) {
    const d = getBbtlDerivedValues(st);

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 22;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      const before = typeof o.before === 'number' ? o.before : 0;
      const after = typeof o.after === 'number' ? o.after : 60;
      const line = typeof o.line === 'number' ? o.line : 276;
      pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('', { after: 0 })}</w:tc>`;
    };

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const infoRow = (label, value, opts) => {
      const o = opts || {};
      const lblP = wPara(wRun(label, { sz: 22, b: true, u: !!o.uLabel }), { before: 0, after: 0, line: 260 });
      const colP = wPara(wRun(':', { sz: 22 }), { before: 0, after: 0, line: 260, jc: 'center' });
      const valP = wPara(wRun(value || '', { sz: 22, b: !!o.bVal }), { before: 0, after: 0, line: 260 });
      return `<w:tr>${wCell(lblP, 2380)}${wCell(colP, 300)}${wCell(valP, 7286)}</w:tr>`;
    };

    const buyerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN MUA (BÊN A)', d.buyerName, { uLabel: true, bVal: true })}
        ${infoRow('Trụ sở đăng ký', d.buyerAddr, { bVal: true })}
        ${infoRow('Mã số thuế', d.buyerTax, { bVal: true })}
        ${infoRow('Đại diện bởi', d.buyerRepName, { bVal: true })}
        ${infoRow('Chức Vụ', d.buyerRepRole, { bVal: true })}
      </w:tbl>`;

    const sellerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN BÁN (BÊN B)', HD_SELLER_DEFAULT.name, { uLabel: true, bVal: true })}
        ${infoRow('Trụ sở đăng ký', HD_SELLER_DEFAULT.addr)}
        ${infoRow('Siêu thị bán hàng', HD_SELLER_DEFAULT.office)}
        ${infoRow('Mã số thuế', HD_SELLER_DEFAULT.tax)}
        ${infoRow('Đại diện bởi', d.sellerRepShort, { bVal: true })}
        ${infoRow('Chức Vụ', d.sellerRoleShort, { bVal: true })}
      </w:tbl>`;

    const sigTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="4983"/><w:gridCol w:w="4983"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN A', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN B', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
        <w:tr>
          <w:trPr><w:trHeight w:val="1850" w:hRule="atLeast"/></w:trPr>
          ${wCell(wPara('', { after: 0 }), 4983)}
          ${wCell(wPara('', { after: 0 }), 4983)}
        </w:tr>
        <w:tr>
          ${wCell(wPara(wRun(d.buyerRepName || '', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun(d.sellerRepShort, { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
      </w:tbl>`;

    const docNoRuns = d.noClean
      ? [wRun('Số: ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun(' - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })]
      : [wRun('Số:         - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })];
    const refContractRuns = d.noClean
      ? [wRun('-    Căn cứ Hợp đồng số ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun('-', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })]
      : [wRun('-    Căn cứ Hợp đồng số           ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })];
    const handOverRuns = d.handOverDate
      ? [wRun('-    Căn cứ Biên bản giao nhận hàng hóa, sản phẩm/dịch vụ ngày: ', { sz: 22 }), wRun(d.handOverDate, { sz: 22, b: true })]
      : [wRun('-    Căn cứ Biên bản giao nhận hàng hóa, sản phẩm/dịch vụ ngày:', { sz: 22 })];
    const dateLineRuns = [
      wRun('-    ', { sz: 22 }),
      wRun('Hôm nay ngày ', { sz: 22, i: true }),
      wRun(d.dayClean || '.....', { sz: 22, i: true, b: !!d.dayClean }),
      wRun(' tháng ', { sz: 22, i: true }),
      wRun(d.monthClean || '.....', { sz: 22, i: true, b: !!d.monthClean }),
      wRun(' năm ', { sz: 22, i: true }),
      wRun(d.yearStr, { sz: 22, i: true, b: true })
    ];

    const bodyParts = [
      wPara(wRun('BIÊN BẢN THANH LÝ HỢP ĐỒNG', { sz: 27, b: true }), { before: 0, after: 45, line: 260, jc: 'center' }),
      wPara(docNoRuns, { before: 0, after: 220, line: 260, jc: 'center' }),
      wPara(refContractRuns, { before: 0, after: 55, left: 420 }),
      wPara(handOverRuns, { before: 0, after: 55, left: 420 }),
      wPara(dateLineRuns, { before: 0, after: 180, left: 420 }),
      buyerTbl,
      wPara('', { before: 0, after: 100, line: 120 }),
      sellerTbl,
      wPara(wRun('Hai bên thống nhất thỏa thuận nội dung thanh lý hợp đồng như sau:', { sz: 22 }), { before: 140, after: 90, left: 400 }),
      wPara([wRun('Điều 1:', { sz: 22, b: true }), wRun(' Nội dung giao dịch', { sz: 22 })], { before: 40, after: 60 }),
      wPara(wRun('1.1       Chất lượng và Quy cách hàng hóa, sản phẩm : đảm bảo đạt yêu cầu', { sz: 22 }), { before: 0, after: 45, left: 320 }),
      wPara(wRun('1.2       Bên A đã nhận hóa đơn do bên B xuất theo quy định', { sz: 22 }), { before: 0, after: 110, left: 320 }),
      wPara([wRun('Điều 2:', { sz: 22, b: true }), wRun(' Giá trị thanh lý :', { sz: 22 })], { before: 40, after: 60 }),
      wPara([wRun('2.1       Tổng giá trị thanh lý : ', { sz: 22 }), wRun(d.totalMoneyText || '', { sz: 22, b: true })], { before: 0, after: 45, left: 320 }),
      wPara(wRun('2.2       Thời gian thanh toán : Trước khi bên B giao hàng', { sz: 22 }), { before: 0, after: 120, left: 320 }),
      wPara(wRun('Thanh lý hợp đồng này được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.', { sz: 22 }), { before: 0, after: 280 }),
      sigTbl
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1020" w:right="970" w:bottom="900" w:left="970" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    return buildStoreZipBytes([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  }

  let tgddLogoDataUrl = '';
  let tgddLogoPngBytes = null;

  async function ensureTgddLogoAssets() {
    if (tgddLogoDataUrl && tgddLogoPngBytes) {
      return { dataUrl: tgddLogoDataUrl, pngBytes: tgddLogoPngBytes };
    }
    try {
      const resp = await fetch('assets/tgdd-logo-color.png?v=20261223_v1');
      if (resp && resp.ok) {
        const buf = await resp.arrayBuffer();
        tgddLogoPngBytes = new Uint8Array(buf);
        const blob = new Blob([tgddLogoPngBytes], { type: 'image/png' });
        tgddLogoDataUrl = await new Promise((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : 'assets/tgdd-logo-color.png');
          fr.onerror = () => resolve('assets/tgdd-logo-color.png');
          fr.readAsDataURL(blob);
        });
      }
    } catch (e) { }
    return {
      dataUrl: tgddLogoDataUrl || 'assets/tgdd-logo-color.png',
      pngBytes: tgddLogoPngBytes
    };
  }

  function getTycttDerivedValues(st) {
    const s = st || hdState;
    const base = getBbtlDerivedValues(s);
    const sum = computeHopDongSummary(s);
    const now = new Date();
    const dayStr = String(s.signDay || '').trim() || String(now.getDate()).padStart(2, '0');
    const monthStr = String(s.signMonth || '').trim() || String(now.getMonth() + 1).padStart(2, '0');
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const rawWords = isTthhValueFilled(s.amountWordsOverride) ? String(s.amountWordsOverride).trim() : (sum.words || '');
    const wordsWithDot = rawWords ? (rawWords.endsWith('.') ? rawWords : `${rawWords}.`) : '';
    return Object.assign({}, base, {
      letterDateText: `Cà Mau, ngày  ${dayStr}  tháng  ${monthStr}   năm ${yearStr}`,
      yearStr,
      wordsWithDot,
      payDeadlineDay: String(s.payDeadlineDay || '').trim(),
      payDeadlineMonth: String(s.payDeadlineMonth || '').trim()
    });
  }

  function buildTycttFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `TYCTT_${slug}` : 'TYCTT';
  }

  function buildTycttDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `TYCTT_${cleaned}.docx` : 'TYCTT.docx';
  }

  function buildTycttInnerHtml(st, isPrint, logoSrcOverride) {
    const d = getTycttDerivedValues(st);
    const logoSrc = logoSrcOverride || tgddLogoDataUrl || 'assets/tgdd-logo-color.png';
    const showVal = (val, ph, syncKey, multiline) => {
      const hasVal = isTthhValueFilled(val);
      const rendered = hasVal
        ? (multiline ? escapeTthhMultiline(val) : escapeHtml(val))
        : (isPrint ? '' : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`);
      return isPrint ? rendered : `<span data-bbnt-sync="${syncKey}">${rendered}</span>`;
    };
    const fCls = (v) => (isTthhValueFilled(v) ? ' is-filled' : '');
    const deadlineHtml = isPrint
      ? `<strong class="tyctt-red">${d.payDeadlineDay ? escapeHtml(d.payDeadlineDay) : '&nbsp;&nbsp;&nbsp;&nbsp;'} / ${d.payDeadlineMonth ? escapeHtml(d.payDeadlineMonth) : '&nbsp;&nbsp;&nbsp;&nbsp;'}/${escapeHtml(d.yearStr)}</strong>`
      : `<input type="text" class="hd-inline-input tyctt-deadline-inp${fCls(d.payDeadlineDay)}" data-hd-doc-field="payDeadlineDay" value="${escapeHtml(d.payDeadlineDay)}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Ngày hạn thanh toán"><strong class="tyctt-red"> / </strong><input type="text" class="hd-inline-input tyctt-deadline-inp${fCls(d.payDeadlineMonth)}" data-hd-doc-field="payDeadlineMonth" value="${escapeHtml(d.payDeadlineMonth)}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Tháng hạn thanh toán"><strong class="tyctt-red">/<span data-bbnt-sync="tycttYear">${escapeHtml(d.yearStr)}</span></strong>`;

    return `
      <div class="hd-page-body">
        <table class="tyctt-hdr-table">
          <colgroup>
            <col style="width: 36%;">
            <col style="width: 11%;">
            <col style="width: 53%;">
          </colgroup>
          <tbody>
            <tr>
              <td rowspan="3" class="tyctt-logo-cell">
                <img class="tyctt-logo-img" src="${logoSrc}" alt="thegioididong.com">
              </td>
              <td colspan="2" class="tyctt-co-name">${escapeHtml(HD_SELLER_DEFAULT.name)}</td>
            </tr>
            <tr>
              <td class="tyctt-hdr-lbl">Địa chỉ</td>
              <td class="tyctt-hdr-addr">Số 2A, Đường Trần Hưng Đạo, Khóm 6, Phường<br>Tân Thành, Tỉnh Cà Mau, Việt Nam.</td>
            </tr>
            <tr>
              <td class="tyctt-hdr-lbl">Tel</td>
              <td class="tyctt-hdr-tel">: 18001060 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; fax : (028) 38.125961</td>
            </tr>
          </tbody>
        </table>

        <div class="tyctt-date-right"${isPrint ? '' : ' data-bbnt-sync="tycttDate"'}>${escapeHtml(d.letterDateText)}</div>
        <div class="tyctt-title">THƯ YÊU CẦU THANH TOÁN</div>

        <p class="tyctt-recip-p"><strong class="tyctt-red"><u>Kính gởi:</u></strong> &nbsp;<strong>${showVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', 'buyerName', false)}</strong></p>
        <p class="tyctt-recip-p"><span class="tyctt-red">Địa chỉ:</span> <strong>${showVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', 'buyerAddr', true)}</strong></p>
        <p class="tyctt-recip-p"><span class="tyctt-red">Mã số thuế:</span> <strong>${showVal(d.buyerTax, '(Đồng bộ Mã số thuế)', 'buyerTax', false)}</strong></p>

        <p class="tyctt-amount-p"><span class="tyctt-red">Quý Công ty vui lòng thanh toán số tiền:</span> ${showVal(d.totalMoneyText, '(Đồng bộ Tổng tiền từ Hợp Đồng)', 'totalMoney', false)}</p>
        <p class="tyctt-words-p"><span class="tyctt-red">Bằng chữ:</span> ${showVal(d.wordsWithDot, '(Đồng bộ Tổng giá bằng chữ)', 'tycttWords', false)}</p>

        <p class="tyctt-bank-intro">Bằng hình thức chuyển khoản theo thông tin sau :</p>
        <ul class="tyctt-bank-list">
          <li><span class="tyctt-chk">&#10003;</span><span><span class="tyctt-red tyctt-bank-lbl">Chủ tài khoản</span> : <strong>${escapeHtml(HD_SELLER_DEFAULT.sigCompany)}</strong></span></li>
          <li><span class="tyctt-chk tyctt-red">&#10003;</span><span><span class="tyctt-red tyctt-bank-lbl">Số tài khoản</span> : <strong>${escapeHtml(HD_SELLER_DEFAULT.account)}</strong></span></li>
          <li><span class="tyctt-chk tyctt-red">&#10003;</span><span><span class="tyctt-red tyctt-bank-lbl">Tại ngân hàng</span> : <strong>Vietcombank</strong></span></li>
          <li><span class="tyctt-chk tyctt-red">&#10003;</span><span class="tyctt-red">Địa chỉ ngân hàng : CN Tân Bình</span></li>
          <li><span class="tyctt-chk">&#10003;</span><span><span class="tyctt-red tyctt-bank-lbl">Swiffcode</span> : BFTVVNVX</span></li>
        </ul>

        <p class="tyctt-deadline-p">Quý công ty vui lòng thanh toán trước ngày &nbsp;${deadlineHtml} để chúng tôi giao hàng</p>
        <p class="tyctt-closing-p">Trân trọng !</p>
        <p class="tyctt-sig-company">${escapeHtml(HD_SELLER_DEFAULT.name)}</p>
      </div>`;
  }

  function buildTycttEditorHtml(st) {
    return `
      <div class="hd-page-shell" data-hd-page-shell="tyctt">
        <div class="hd-page-badge">Thư Yêu Cầu Thanh Toán (1 trang — tự đồng bộ với Hợp Đồng)</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page tyctt-a4-page" data-hd-page="tyctt">
            ${buildTycttInnerHtml(st, false)}
          </div>
        </div>
      </div>`;
  }

  function buildTycttPrintHtml(st, logoSrcOverride) {
    return `<div class="hd-a4-page tyctt-a4-page" data-hd-print-page="tyctt">${buildTycttInnerHtml(st, true, logoSrcOverride)}</div>`;
  }

  function buildTycttDocxUint8Array(st, logoBytesOverride) {
    const d = getTycttDerivedValues(st);
    const pngBytes = logoBytesOverride instanceof Uint8Array ? logoBytesOverride : tgddLogoPngBytes;
    const hasLogo = !!(pngBytes && pngBytes.length > 0);
    const RED = 'C81E1E';

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 22;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      const before = typeof o.before === 'number' ? o.before : 0;
      const after = typeof o.after === 'number' ? o.after : 60;
      const line = typeof o.line === 'number' ? o.line : 276;
      pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      if (o.gridSpan && o.gridSpan > 1) tcPr += `<w:gridSpan w:val="${o.gridSpan}"/>`;
      if (o.vMerge) tcPr += o.vMerge === 'restart' ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>';
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('', { after: 0 })}</w:tc>`;
    };

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const logoRunXml = hasLogo ? `
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
            <wp:extent cx="2232000" cy="640800"/>
            <wp:docPr id="1" name="TGDD Logo"/>
            <wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>
            <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:nvPicPr><pic:cNvPr id="0" name="tgdd-logo-color.png"/><pic:cNvPicPr/></pic:nvPicPr>
                  <pic:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
                  <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2232000" cy="640800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>` : wRun('thegioididong.com', { sz: 26, b: true });

    const hdrTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10086" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="3620"/><w:gridCol w:w="1080"/><w:gridCol w:w="5386"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(logoRunXml, { before: 0, after: 0, line: 240 }), 3620, { vMerge: 'restart' })}
          ${wCell(wPara(wRun(HD_SELLER_DEFAULT.name, { sz: 20, b: true }), { before: 0, after: 0, line: 245 }), 6466, { gridSpan: 2 })}
        </w:tr>
        <w:tr>
          ${wCell(wPara('', { after: 0 }), 3620, { vMerge: 'continue' })}
          ${wCell(wPara(wRun('Địa chỉ', { sz: 20 }), { before: 0, after: 0, line: 250 }), 1080)}
          ${wCell(wPara(wRun('Số 2A, Đường Trần Hưng Đạo, Khóm 6, Phường\nTân Thành, Tỉnh Cà Mau, Việt Nam.', { sz: 20, b: true }), { before: 0, after: 0, line: 255, jc: 'center' }), 5386)}
        </w:tr>
        <w:tr>
          ${wCell(wPara('', { after: 0 }), 3620, { vMerge: 'continue' })}
          ${wCell(wPara(wRun('Tel', { sz: 20 }), { before: 0, after: 0, line: 250 }), 1080)}
          ${wCell(wPara(wRun(': 18001060         fax : (028) 38.125961', { sz: 20 }), { before: 0, after: 0, line: 250 }), 5386)}
        </w:tr>
      </w:tbl>`;

    const dlDay = d.payDeadlineDay || '     ';
    const dlMon = d.payDeadlineMonth || '     ';

    const bodyParts = [
      hdrTbl,
      wPara(wRun(d.letterDateText, { sz: 22, b: true, color: RED }), { before: 320, after: 120, jc: 'right' }),
      wPara(wRun('THƯ YÊU CẦU THANH TOÁN', { sz: 28, b: true }), { before: 0, after: 220, jc: 'center' }),
      wPara([
        wRun('Kính gởi:', { sz: 22, b: true, u: true, color: RED }),
        wRun(`  ${d.buyerName || ''}`, { sz: 22, b: true })
      ], { before: 0, after: 45 }),
      wPara([
        wRun('Địa chỉ: ', { sz: 22, color: RED }),
        wRun(d.buyerAddr || '', { sz: 22, b: true })
      ], { before: 0, after: 45 }),
      wPara([
        wRun('Mã số thuế: ', { sz: 22, color: RED }),
        wRun(d.buyerTax || '', { sz: 22, b: true })
      ], { before: 0, after: 220 }),
      wPara([
        wRun('Quý Công ty vui lòng thanh toán số tiền: ', { sz: 23, b: true, color: RED }),
        wRun(d.totalMoneyText || '', { sz: 23, b: true })
      ], { before: 0, after: 110 }),
      wPara([
        wRun('Bằng chữ: ', { sz: 22, b: true, u: true, color: RED }),
        wRun(d.wordsWithDot || '', { sz: 22, b: true, u: true })
      ], { before: 0, after: 320, left: 160 }),
      wPara(wRun('Bằng hình thức chuyển khoản theo thông tin sau :', { sz: 22 }), { before: 0, after: 140 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun('Chủ tài khoản  ', { sz: 22, color: RED }),
        wRun(': ', { sz: 22 }),
        wRun(HD_SELLER_DEFAULT.sigCompany, { sz: 22, b: true })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true, color: RED }),
        wRun('Số tài khoản    ', { sz: 22, color: RED }),
        wRun(': ', { sz: 22 }),
        wRun(HD_SELLER_DEFAULT.account, { sz: 22, b: true })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true, color: RED }),
        wRun('Tại ngân hàng  ', { sz: 22, color: RED }),
        wRun(': ', { sz: 22 }),
        wRun('Vietcombank', { sz: 22, b: true })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true, color: RED }),
        wRun('Địa chỉ ngân hàng : CN Tân Bình', { sz: 22, color: RED })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun('Swiffcode        ', { sz: 22, color: RED }),
        wRun(': BFTVVNVX', { sz: 22 })
      ], { before: 0, after: 220, left: 320 }),
      wPara([
        wRun('Quý công ty vui lòng thanh toán trước ngày  ', { sz: 22 }),
        wRun(`${dlDay} / ${dlMon}/${d.yearStr}`, { sz: 22, b: true, color: RED }),
        wRun(' để chúng tôi giao hàng', { sz: 22 })
      ], { before: 0, after: 180 }),
      wPara(wRun('Trân trọng !', { sz: 22 }), { before: 0, after: 320 }),
      wPara(wRun(HD_SELLER_DEFAULT.name, { sz: 22, b: true }), { before: 0, after: 0, left: 3600 })
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="850" w:right="910" w:bottom="900" w:left="910" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${hasLogo ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>' : ''}
</Relationships>`;

    const entries = [
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ];
    if (hasLogo) {
      entries.push({ name: 'word/media/image1.png', data: pngBytes });
    }
    return buildStoreZipBytes(entries);
  }

  function applyHopDongPreviewScale() {
    const stageEl = document.getElementById('stHdPreviewStage');
    const stackEl = document.getElementById('stHdPagesStack');
    if (!stageEl || !stackEl) return;
    const wraps = stackEl.querySelectorAll('.hd-a4-scale-wrap');
    if (!wraps.length) return;
    const availW = getDocStageInnerWidth(stageEl);
    let anyNeedsScroll = false;
    wraps.forEach(wrap => {
      const pageEl = wrap.querySelector('.hd-a4-page');
      if (!pageEl) return;
      const natW = pageEl.offsetWidth || 794;
      const natH = pageEl.offsetHeight || 1122;
      const fitScale = Math.min(1, availW / natW);
      const scale = (hdMobileZoom && fitScale < 0.88) ? Math.min(1, 0.88) : fitScale;
      const scaledW = Math.ceil(natW * scale);
      const scaledH = Math.ceil(natH * scale);
      if (scaledW > availW + 2) anyNeedsScroll = true;
      pageEl.style.transformOrigin = 'top left';
      pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
      wrap.style.width = `${scaledW}px`;
      wrap.style.height = `${scaledH}px`;
    });
    stageEl.style.justifyContent = anyNeedsScroll ? 'flex-start' : 'center';
  }

  function syncHopDongFormInputsFromState() {
    const ws = document.getElementById('hdWorkspaceRoot');
    if (!ws) return;
    ws.querySelectorAll('[data-hd-form-field]').forEach(el => {
      const key = el.dataset.hdFormField;
      if (!key || !(key in hdState)) return;
      const val = String(hdState[key] == null ? '' : hdState[key]);
      if (document.activeElement !== el && el.value !== val) {
        el.value = val;
      }
      if (el.classList && el.classList.contains('hd-buyer-field')) {
        el.classList.toggle('is-filled', isTthhValueFilled(val));
      }
    });
    ws.querySelectorAll('[data-hd-vat]').forEach(btn => {
      const v = parseInt(btn.dataset.hdVat, 10);
      btn.classList.toggle('active', v === hdState.vatRate);
    });
  }

  function updateHopDongRowControlsUi() {
    const count = Array.isArray(hdState.rows) ? hdState.rows.length : 0;
    const pill = document.getElementById('stHdRowCountPill');
    if (pill) pill.textContent = `${count} dòng`;
    const btnAdd = document.getElementById('stHdBtnAddRow');
    if (btnAdd) btnAdd.disabled = count >= HD_MAX_ROWS;
    const btnDel = document.getElementById('stHdBtnDelRow');
    if (btnDel) btnDel.disabled = count <= HD_MIN_ROWS;
  }

  function syncHopDongDocTabsUi() {
    const tabsWrap = document.getElementById('stHdDocTabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('[data-hd-doc-tab]').forEach(btn => {
        const isActive = btn.dataset.hdDocTab === hdActiveDocTab;
        if (btn.classList) btn.classList.toggle('active', isActive);
        if (typeof btn.setAttribute === 'function') {
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
      });
    }
    const isSingle = hdActiveDocTab === 'bbnt' || hdActiveDocTab === 'bbtl' || hdActiveDocTab === 'tyctt';
    const docLabel = hdActiveDocTab === 'bbnt'
      ? 'Biên Bản Nghiệm Thu'
      : (hdActiveDocTab === 'bbtl'
        ? 'Biên Bản Thanh Lý'
        : (hdActiveDocTab === 'tyctt' ? 'Thư Yêu Cầu Thanh Toán' : 'Hợp Đồng Mua Bán'));
    const docPrefix = hdActiveDocTab === 'bbnt'
      ? 'BBNT_BÊN MUA'
      : (hdActiveDocTab === 'bbtl'
        ? 'BBTL_BÊN MUA'
        : (hdActiveDocTab === 'tyctt' ? 'TYCTT_BÊN MUA' : 'HĐMB_BÊN MUA'));
    const btnPrint = document.getElementById('stHdBtnPrint');
    if (btnPrint) {
      btnPrint.innerHTML = isSingle
        ? '<i class="fa-solid fa-print"></i> In A4 (1 trang)'
        : '<i class="fa-solid fa-print"></i> In A4 (3 trang)';
      btnPrint.title = `In trực tiếp ${docLabel} (${isSingle ? '1' : '3'} trang A4 đứng)`;
    }
    const btnDocx = document.getElementById('stHdBtnExportDocx');
    if (btnDocx) {
      btnDocx.title = `Xuất file Word (.docx) ${docLabel} (${docPrefix})`;
    }
    const btnPdf = document.getElementById('stHdBtnExportPdf');
    if (btnPdf) {
      btnPdf.title = `Xuất file PDF ${docLabel} (${isSingle ? '1' : '3'} trang A4 đứng)`;
    }
  }

  function setHopDongActiveDocTab(tabName) {
    hdActiveDocTab = (tabName === 'bbnt' || tabName === 'bbtl' || tabName === 'tyctt') ? tabName : 'hopdong';
    renderHopDong2026Tab();
  }

  function renderHopDong2026Tab() {
    const stackEl = document.getElementById('stHdPagesStack');
    if (!stackEl) return;
    stackEl.innerHTML = hdActiveDocTab === 'bbnt'
      ? buildBbntEditorHtml(hdState)
      : (hdActiveDocTab === 'bbtl'
        ? buildBbtlEditorHtml(hdState)
        : (hdActiveDocTab === 'tyctt' ? buildTycttEditorHtml(hdState) : buildHopDongEditorHtml(hdState)));
    stackEl.querySelectorAll('textarea.hd-inline-textarea').forEach(autoResizeTthhTextarea);
    syncHopDongDocTabsUi();
    syncHopDongFormInputsFromState();
    updateHopDongRowControlsUi();
    updateHopDongSyncBannerUi();
    applyHopDongPreviewScale();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        stackEl.querySelectorAll('textarea.hd-inline-textarea').forEach(autoResizeTthhTextarea);
        applyHopDongPreviewScale();
      });
    }
  }

  function insertHopDongRowAt(afterIdx) {
    if (!Array.isArray(hdState.rows)) hdState.rows = [createHopDongRow('01')];
    if (hdState.rows.length >= HD_MAX_ROWS) {
      if (typeof showToast === 'function') showToast(`Tối đa ${HD_MAX_ROWS} dòng hàng hóa`, 'warning');
      return;
    }
    const idx = typeof afterIdx === 'number' && afterIdx >= 0 && afterIdx < hdState.rows.length
      ? afterIdx + 1
      : hdState.rows.length;
    const nextNum = idx + 1;
    const sttStr = nextNum < 10 ? `0${nextNum}` : String(nextNum);
    hdState.rows.splice(idx, 0, createHopDongRow(sttStr));
    saveHopDongState();
    renderHopDong2026Tab();
    const stackEl = document.getElementById('stHdPagesStack');
    if (stackEl) {
      const target = stackEl.querySelector(`[data-hd-row="${idx}"][data-hd-col="desc"]`);
      if (target && typeof target.focus === 'function') target.focus();
    }
  }

  function deleteHopDongRowAt(rowIdx) {
    if (!Array.isArray(hdState.rows) || hdState.rows.length <= HD_MIN_ROWS) {
      if (typeof showToast === 'function') showToast('Bảng hàng hóa cần tối thiểu 1 dòng', 'info');
      return;
    }
    const idx = typeof rowIdx === 'number' && rowIdx >= 0 && rowIdx < hdState.rows.length
      ? rowIdx
      : hdState.rows.length - 1;
    hdState.rows.splice(idx, 1);
    saveHopDongState();
    renderHopDong2026Tab();
  }

  async function printHopDong2026A4() {
    let logoSrc = '';
    if (hdActiveDocTab === 'tyctt') {
      const assets = await ensureTgddLogoAssets();
      logoSrc = assets.dataUrl;
    }
    const pagesHtml = hdActiveDocTab === 'bbnt'
      ? buildBbntPrintHtml(hdState)
      : (hdActiveDocTab === 'bbtl'
        ? buildBbtlPrintHtml(hdState)
        : (hdActiveDocTab === 'tyctt' ? buildTycttPrintHtml(hdState, logoSrc) : buildHopDongPrintPagesHtml(hdState)));
    const fileBase = hdActiveDocTab === 'bbnt'
      ? buildBbntFileBaseName(hdState)
      : (hdActiveDocTab === 'bbtl'
        ? buildBbtlFileBaseName(hdState)
        : (hdActiveDocTab === 'tyctt' ? buildTycttFileBaseName(hdState) : buildHopDongFileBaseName(hdState)));
    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = '297mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>${escapeHtml(fileBase)}</title>
  <style>${buildHopDongPrintStyleCss(false)}</style>
</head>
<body>${pagesHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      setTimeout(() => {
        const prevTitle = document.title;
        try { document.title = fileBase; } catch (e) { }
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          try { document.title = prevTitle; } catch (e) { }
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      }, 120);
    };
  }

  async function exportHopDong2026Pdf() {
    if (hdExportingPdf) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF ? window.jspdf.jsPDF : null;
    const h2c = typeof window.html2canvas === 'function' ? window.html2canvas : null;
    if (!jspdfLib || !h2c) {
      if (typeof showToast === 'function') showToast('Đang mở hộp thoại Lưu PDF trình duyệt...', 'info');
      return printHopDong2026A4();
    }

    const btnPdf = document.getElementById('stHdBtnExportPdf');
    const prevBtnHtml = btnPdf ? btnPdf.innerHTML : '';
    hdExportingPdf = true;
    if (btnPdf) {
      btnPdf.disabled = true;
      btnPdf.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xuất PDF...';
    }

    let host = null;
    try {
      let logoSrc = '';
      if (hdActiveDocTab === 'tyctt') {
        const assets = await ensureTgddLogoAssets();
        logoSrc = assets.dataUrl;
      }
      const fileBase = hdActiveDocTab === 'bbnt'
        ? buildBbntFileBaseName(hdState)
        : (hdActiveDocTab === 'bbtl'
          ? buildBbtlFileBaseName(hdState)
          : (hdActiveDocTab === 'tyctt' ? buildTycttFileBaseName(hdState) : buildHopDongFileBaseName(hdState)));
      const fileName = `${fileBase}.pdf`;
      const pagesHtml = hdActiveDocTab === 'bbnt'
        ? buildBbntPrintHtml(hdState)
        : (hdActiveDocTab === 'bbtl'
          ? buildBbtlPrintHtml(hdState)
          : (hdActiveDocTab === 'tyctt' ? buildTycttPrintHtml(hdState, logoSrc) : buildHopDongPrintPagesHtml(hdState)));

      host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.position = 'fixed';
      host.style.left = '-10000px';
      host.style.top = '0';
      host.style.width = '794px';
      host.style.background = '#ffffff';
      host.style.zIndex = '-1';
      host.innerHTML = `<style>${buildHopDongPrintStyleCss(true)}</style>${pagesHtml}`;
      document.body.appendChild(host);

      const pageNodes = Array.from(host.querySelectorAll('.hd-a4-page'));
      if (!pageNodes.length) throw new Error('Missing contract pages');

      const pdf = new jspdfLib({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      const pageWmm = 210;
      const pageHmm = 297;
      let pdfPageCount = 0;

      for (let i = 0; i < pageNodes.length; i++) {
        const node = pageNodes[i];
        node.style.width = '794px';
        node.style.minHeight = '1122px';
        const capW = node.offsetWidth || 794;
        const capH = Math.max(1122, node.scrollHeight || node.offsetHeight || 1122);
        const canvas = await h2c(node, {
          scale: 2.2,
          width: capW,
          height: capH,
          windowWidth: capW,
          windowHeight: capH,
          backgroundColor: '#ffffff',
          useCORS: true,
          allowTaint: false,
          logging: false
        });
        const imgHmm = (canvas.height * pageWmm) / canvas.width;
        if (imgHmm <= pageHmm + 4) {
          if (pdfPageCount > 0) pdf.addPage('a4', 'portrait');
          const fitRatio = imgHmm > pageHmm ? (pageHmm / imgHmm) : 1;
          const drawW = pageWmm * fitRatio;
          const drawH = imgHmm * fitRatio;
          const drawX = (pageWmm - drawW) / 2;
          pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', drawX, 0, drawW, drawH, `hd2026_p${pdfPageCount + 1}`, 'FAST');
          pdfPageCount++;
        } else {
          const sliceHpx = Math.floor((canvas.width * pageHmm) / pageWmm);
          let offsetY = 0;
          while (offsetY < canvas.height - 4) {
            const curH = Math.min(sliceHpx, canvas.height - offsetY);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = curH;
            const sctx = sliceCanvas.getContext('2d');
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sctx.drawImage(canvas, 0, offsetY, canvas.width, curH, 0, 0, canvas.width, curH);
            if (pdfPageCount > 0) pdf.addPage('a4', 'portrait');
            const curHmm = (curH * pageWmm) / canvas.width;
            pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pageWmm, curHmm, `hd2026_p${pdfPageCount + 1}`, 'FAST');
            offsetY += sliceHpx;
            pdfPageCount++;
          }
        }
      }

      pdf.save(fileName);
      if (typeof showToast === 'function') {
        showToast(`Đã xuất file ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không xuất được PDF trực tiếp, đang mở hộp thoại In/Lưu PDF...', 'warning');
      }
      printHopDong2026A4();
    } finally {
      if (host && host.parentNode) host.parentNode.removeChild(host);
      hdExportingPdf = false;
      if (btnPdf) {
        btnPdf.disabled = false;
        btnPdf.innerHTML = prevBtnHtml;
      }
    }
  }

  function buildHopDongDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `HĐMB_${cleaned}.docx` : 'HĐMB.docx';
  }

  function encodeUtf8Bytes(str) {
    const text = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text);
    }
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
        const next = text.charCodeAt(++i);
        c = ((c - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
      }
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c < 0x10000) {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      } else {
        out.push(
          0xf0 | (c >> 18),
          0x80 | ((c >> 12) & 0x3f),
          0x80 | ((c >> 6) & 0x3f),
          0x80 | (c & 0x3f)
        );
      }
    }
    return new Uint8Array(out);
  }

  let hdCrc32Table = null;
  function computeCrc32(bytes) {
    if (!hdCrc32Table) {
      hdCrc32Table = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
          c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        hdCrc32Table[i] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = hdCrc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildStoreZipBytes(entries) {
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach(entry => {
      const nameBytes = encodeUtf8Bytes(entry.name);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : encodeUtf8Bytes(entry.data);
      const crc = computeCrc32(dataBytes);
      const size = dataBytes.length;

      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034b50, true);
      lhv.setUint16(4, 20, true);
      lhv.setUint16(6, 0x0800, true);
      lhv.setUint16(8, 0, true);
      lhv.setUint16(10, dosTime, true);
      lhv.setUint16(12, dosDate, true);
      lhv.setUint32(14, crc, true);
      lhv.setUint32(18, size, true);
      lhv.setUint32(22, size, true);
      lhv.setUint16(26, nameBytes.length, true);
      lhv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014b50, true);
      chv.setUint16(4, 20, true);
      chv.setUint16(6, 20, true);
      chv.setUint16(8, 0x0800, true);
      chv.setUint16(10, 0, true);
      chv.setUint16(12, dosTime, true);
      chv.setUint16(14, dosDate, true);
      chv.setUint32(16, crc, true);
      chv.setUint32(20, size, true);
      chv.setUint32(24, size, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint16(30, 0, true);
      chv.setUint16(32, 0, true);
      chv.setUint16(34, 0, true);
      chv.setUint16(36, 0, true);
      chv.setUint32(38, 0, true);
      chv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    });

    const centralOffset = offset;
    let centralSize = 0;
    centralParts.forEach(p => { centralSize += p.length; });

    const eocd = new Uint8Array(22);
    const eocdv = new DataView(eocd.buffer);
    eocdv.setUint32(0, 0x06054b50, true);
    eocdv.setUint16(4, 0, true);
    eocdv.setUint16(6, 0, true);
    eocdv.setUint16(8, entries.length, true);
    eocdv.setUint16(10, entries.length, true);
    eocdv.setUint32(12, centralSize, true);
    eocdv.setUint32(16, centralOffset, true);
    eocdv.setUint16(20, 0, true);

    const totalLen = centralOffset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    localParts.forEach(p => { out.set(p, pos); pos += p.length; });
    centralParts.forEach(p => { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  function escapeXmlText(val) {
    return String(val == null ? '' : val)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function buildHopDongDocxUint8Array(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createHopDongRow('01')];
    const sum = computeHopDongSummary(s);
    const wordsVal = isTthhValueFilled(s.amountWordsOverride) ? s.amountWordsOverride : sum.words;
    const preTaxTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
    const vatTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
    const totalTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const noStr = isTthhValueFilled(s.contractNo) ? s.contractNo.trim() : '____';
    const dayStr = isTthhValueFilled(s.signDay) ? s.signDay.trim() : '___';
    const monthStr = isTthhValueFilled(s.signMonth) ? s.signMonth.trim() : '___';
    const repPrint = getHopDongBuyerRepPrintText(s);
    const buyerNameUpper = String(s.buyerName || '').trim().toUpperCase();
    const buyerRepUpper = String(s.buyerRepName || '').trim().toUpperCase();
    const buyerRoleUpper = String(s.buyerRepRole || '').trim().toUpperCase();

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 21;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      if (o.keepNext) pPr += '<w:keepNext/>';
      if (o.pageBreakBefore) pPr += '<w:pageBreakBefore/>';
      if (o.spacing !== false) {
        const before = typeof o.before === 'number' ? o.before : 0;
        const after = typeof o.after === 'number' ? o.after : 45;
        const line = typeof o.line === 'number' ? o.line : 262;
        pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      }
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const pPrXml = pPr ? `<w:pPr>${pPr}</w:pPr>` : '';
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p>${pPrXml}${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      if (o.gridSpan && o.gridSpan > 1) tcPr += `<w:gridSpan w:val="${o.gridSpan}"/>`;
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('')}</w:tc>`;
    };

    const tblBordersSolid = `
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="6" w:space="0" w:color="000000"/>
      </w:tblBorders>`;

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const cellPara = (text, opts) => wPara(wRun(text, Object.assign({ sz: 20, b: true }, opts)), { before: 0, after: 0, line: 245 });

    const partyRow = (label, value, isMultiline) => {
      const valParas = isMultiline
        ? String(value || '').replace(/\r\n/g, '\n').split('\n').map(ln => cellPara(ln)).join('')
        : cellPara(value || '');
      return `<w:tr>${wCell(cellPara(label), 2500)}${wCell(wPara(wRun(':', { sz: 20, b: true }), { before: 0, after: 0, line: 245, jc: 'center' }), 260)}${wCell(valParas, 7446)}</w:tr>`;
    };

    const partiesTable = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10206" w:type="dxa"/>
          ${tblBordersSolid}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar>
            <w:top w:w="45" w:type="dxa"/><w:left w:w="85" w:type="dxa"/>
            <w:bottom w:w="45" w:type="dxa"/><w:right w:w="85" w:type="dxa"/>
          </w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2500"/><w:gridCol w:w="260"/><w:gridCol w:w="7446"/></w:tblGrid>
        <w:tr>${wCell(wPara(wRun(`BÊN MUA (BÊN A): ${buyerNameUpper}`, { sz: 20, b: true, u: true }), { before: 0, after: 0, line: 245 }), 10206, { gridSpan: 3 })}</w:tr>
        ${partyRow('Trụ sở đăng ký', s.buyerAddr || '', true)}
        ${partyRow('Mã số thuế', s.buyerTax || '', false)}
        ${partyRow('Điện thoại – Fax', s.buyerPhone || '', false)}
        ${partyRow('Số tài khoản', s.buyerAccount || '', false)}
        ${partyRow('Tại ngân hàng', s.buyerBank || '', false)}
        ${partyRow('Đại diện bởi', repPrint || '', false)}
        <w:tr><w:trPr><w:trHeight w:val="220" w:hRule="atLeast"/></w:trPr>${wCell(cellPara(''), 2500)}${wCell(cellPara(''), 260)}${wCell(cellPara(''), 7446)}</w:tr>
        <w:tr>${wCell(wPara(wRun(`BÊN BÁN (BÊN B):  ${HD_SELLER_DEFAULT.name}`, { sz: 20, b: true }), { before: 0, after: 0, line: 245 }), 10206, { gridSpan: 3 })}</w:tr>
        ${partyRow('Trụ sở đăng ký', HD_SELLER_DEFAULT.addr, false)}
        ${partyRow('Văn phòng điều hành', HD_SELLER_DEFAULT.office, false)}
        ${partyRow('Mã số thuế', HD_SELLER_DEFAULT.tax, false)}
        ${partyRow('Điện thoại – Fax', HD_SELLER_DEFAULT.phone, false)}
        ${partyRow('Số tài khoản', HD_SELLER_DEFAULT.account, false)}
        ${partyRow('Tại ngân hàng', HD_SELLER_DEFAULT.bank, false)}
        <w:tr>${wCell(cellPara('Đại diện bởi'), 2500, { vAlign: 'center' })}${wCell(wPara(wRun(':', { sz: 20, b: true }), { before: 0, after: 0, line: 245, jc: 'center' }), 260, { vAlign: 'center' })}${wCell(cellPara(HD_SELLER_DEFAULT.repLine1, { b: false }) + cellPara(HD_SELLER_DEFAULT.repLine2, { b: true }) + cellPara(HD_SELLER_DEFAULT.repLine3, { b: false }), 7446, { vAlign: 'center' })}</w:tr>
      </w:tbl>`;

    const prodDataRowsXml = rows.map(r => {
      const amtDisp = getHopDongRowAmountDisplay(r);
      return `<w:tr><w:trPr><w:trHeight w:val="340" w:hRule="atLeast"/></w:trPr>` +
        wCell(cellPara(r.stt || ''), 1120) +
        wCell(cellPara(r.desc || ''), 4286) +
        wCell(cellPara(r.qty || ''), 1580) +
        wCell(cellPara(r.unitPrice || ''), 1540) +
        wCell(cellPara(amtDisp || ''), 1680) +
        '</w:tr>';
    }).join('');

    const prodTable = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10206" w:type="dxa"/>
          ${tblBordersSolid}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar>
            <w:top w:w="55" w:type="dxa"/><w:left w:w="80" w:type="dxa"/>
            <w:bottom w:w="55" w:type="dxa"/><w:right w:w="80" w:type="dxa"/>
          </w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="1120"/><w:gridCol w:w="4286"/><w:gridCol w:w="1580"/><w:gridCol w:w="1540"/><w:gridCol w:w="1680"/></w:tblGrid>
        <w:tr>
          ${wCell(cellPara('STT/NO.'), 1120)}
          ${wCell(cellPara('Mô tả hàng hóa'), 4286)}
          ${wCell(cellPara('Số lượng'), 1580)}
          ${wCell(cellPara('Đơn giá\n(VND)'), 1540)}
          ${wCell(cellPara('Thành tiền\n(VND)'), 1680)}
        </w:tr>
        ${prodDataRowsXml}
        <w:tr>${wCell(cellPara(`Tổng tiền (chưa thuế) : ${preTaxTxt}`), 8526, { gridSpan: 4 })}${wCell(cellPara(''), 1680)}</w:tr>
        <w:tr>${wCell(cellPara(`Thuế giá trị gia tăng : ${vatTxt}`), 8526, { gridSpan: 4 })}${wCell(cellPara(''), 1680)}</w:tr>
        <w:tr>${wCell(cellPara(`Tổng tiền (đã bao gồm VAT) : ${totalTxt}`), 8526, { gridSpan: 4 })}${wCell(cellPara(''), 1680)}</w:tr>
      </w:tbl>`;

    const sigTable = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10206" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar>
            <w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/>
            <w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/>
          </w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="5103"/><w:gridCol w:w="5103"/></w:tblGrid>
        <w:tr>
          <w:trPr><w:trHeight w:val="2200" w:hRule="atLeast"/></w:trPr>
          ${wCell(wPara(wRun('Đại Diện Bên A', { sz: 21, b: true }), { before: 0, after: 0, jc: 'center' }), 5103)}
          ${wCell(wPara(wRun('Đại Diện Bên B', { sz: 21, b: true }), { before: 0, after: 0, jc: 'center' }), 5103)}
        </w:tr>
        <w:tr>
          ${wCell(
            wPara(wRun(`Bởi: ${buyerNameUpper}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Tên: ${buyerRepUpper}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Chức vụ: ${buyerRoleUpper}`, { sz: 21, b: true }), { before: 0, after: 0, line: 260 }),
            5103
          )}
          ${wCell(
            wPara(wRun(`Bởi: ${HD_SELLER_DEFAULT.sigCompany}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Tên: ${HD_SELLER_DEFAULT.sigName}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Chức vụ: ${HD_SELLER_DEFAULT.sigRole}`, { sz: 21, b: true }), { before: 0, after: 0, line: 260 }),
            5103
          )}
        </w:tr>
      </w:tbl>`;

    const bodyParts = [
      // Trang 1
      wPara(wRun('HỢP ĐỒNG MUA BÁN', { sz: 28, b: true }), { before: 0, after: 25, line: 250, jc: 'center' }),
      wPara([
        wRun('Số./No.: ', { sz: 21 }),
        wRun(noStr, { sz: 21, b: isTthhValueFilled(s.contractNo) }),
        wRun('-', { sz: 21 }),
        wRun(yearStr, { sz: 21, b: true }),
        wRun('/KD-TGDD/HĐMB', { sz: 21 })
      ], { before: 0, after: 110, line: 250, jc: 'center' }),
      wPara([
        wRun('Hôm nay, ngày ', { sz: 21 }),
        wRun(dayStr, { sz: 21, b: isTthhValueFilled(s.signDay) }),
        wRun(' / ', { sz: 21 }),
        wRun(monthStr, { sz: 21, b: isTthhValueFilled(s.signMonth) }),
        wRun(' /', { sz: 21 }),
        wRun(yearStr, { sz: 21, b: true }),
        wRun(' (“', { sz: 21 }),
        wRun('Ngày Ký', { sz: 21, b: true }),
        wRun('”), chúng tôi gồm có:', { sz: 21 })
      ], { before: 0, after: 70, line: 255 }),
      partiesTable,
      wPara([
        wRun('Sau khi bàn bạc, hai bên thống nhất ký kết Hợp Đồng Mua Bán này (“', { sz: 21 }),
        wRun('Hợp Đồng', { sz: 21, b: true }),
        wRun('”) với các điều khoản sau:', { sz: 21 })
      ], { before: 100, after: 80, line: 255, jc: 'both' }),
      wPara([
        wRun('ĐIỀU 1:', { sz: 21, b: true, u: true }),
        wRun(' ĐỐI TƯỢNG HỢP ĐỒNG', { sz: 21, b: true })
      ], { before: 40, after: 50, line: 255, keepNext: true }),
      wPara([
        wRun('1.1  Bên B đồng ý bán và Bên A đồng ý mua sản phẩm của Bên B với chủng loại, tính năng kỹ thuật và giá cả cụ thể như sau (Sau đây gọi tắt là “', { sz: 21 }),
        wRun('Sản Phẩm', { sz: 21, b: true }),
        wRun('”):', { sz: 21 })
      ], { before: 0, after: 70, line: 255, jc: 'both' }),
      prodTable,

      // Trang 2
      wPara(wRun(`Tổng giá bằng chữ: ${wordsVal || ''}`, { sz: 21, b: true, u: true, color: 'DC2626' }), { before: 0, after: 90, line: 260, pageBreakBefore: true }),
      wPara([
        wRun('1.2  Tổng tiền mà Bên A phải thanh toán cho Bên B theo quy định tại Điều 1.1 (“', { sz: 21 }),
        wRun('Giá Sản Phẩm', { sz: 21, b: true }),
        wRun('”) là chi phí cố định không thay đổi trong suốt quá trình thực hiện Hợp Đồng và chưa bao gồm phần chi phí vật tư và/hoặc các chi phí khác phát sinh khi lắp đặt (nếu có). Các chi phí phát sinh này được quy định tại ', { sz: 21 }),
        wRun('website: https://www.dienmayxanh.com/kinh-nghiem-hay/chinh-sach-giao-hang-lap-dat-1261528', { sz: 21, b: true }),
        wRun(' vào thời điểm lắp đặt.', { sz: 21 })
      ], { before: 0, after: 65, line: 262, jc: 'both' }),
      wPara(wRun('1.3  Giá Sản Phẩm được Bên A thanh toán cho Bên B theo quy định tại Điều 3 Hợp Đồng này. Chi phí vật tư và/hoặc chi phí khác phát sinh khi lắp đặt sẽ được thanh toán bằng tiền mặt/chuyển khoản ngay khi Bên B lắp đặt cho Bên A hoàn tất.', { sz: 21 }), { before: 0, after: 65, line: 262, jc: 'both' }),
      wPara(wRun('1.4  Trường hợp Sản Phẩm cần lắp đặt thì Bên A chịu trách nhiệm chuẩn bị các thiết bị sau và điểm chờ đấu nối cụ thể:', { sz: 21 }), { before: 0, after: 50, line: 262, jc: 'both' }),
      wPara([
        wRun('a.    ', { sz: 21 }),
        wRun('Điểm lắp đặt cao trên 4m (tính từ sàn)', { sz: 21, b: true }),
        wRun(' thì ', { sz: 21 }),
        wRun('Bên A tự chuẩn bị thang phù hợp hoặc dàn giáo.', { sz: 21, b: true })
      ], { before: 0, after: 45, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara([
        wRun('b.    Liên quan đến thiết bị cần cấp và thoát nước, Bên A cần phải có ', { sz: 21 }),
        wRun('ống âm chờ cấp vào máy', { sz: 21, b: true }),
        wRun(' và ra ', { sz: 21 }),
        wRun('các thiết bị sẵn tại vị trí lắp máy', { sz: 21, b: true }),
        wRun(' (Đầu chờ nước cấp, đầu ra nóng, Bộ pha nước ra nóng lạnh, ống thoát nước, v.v.).', { sz: 21 })
      ], { before: 0, after: 80, line: 262, left: 360, hanging: 360, jc: 'both' }),

      wPara(wRun('ĐIỀU 2: THỜI GIAN VÀ ĐỊA ĐIỂM GIAO HÀNG', { sz: 21, b: true, u: true }), { before: 40, after: 55, line: 260, keepNext: true }),
      wPara([
        wRun('2.1  ', { sz: 21 }),
        wRun('Thời gian giao hàng:', { sz: 21, b: true }),
        wRun(' Bên B thực hiện giao Hàng hóa trong vòng ba (03) kể từ ngày Bên B được Ngân hàng báo có đúng, đầy đủ Giá Sản Phẩm vào tài khoản ngân hàng của Bên B. Trường hợp ngày Ngân hàng báo có rơi vào thứ bảy, chủ nhật hoặc ngày nghỉ Lễ, Tết theo quy định pháp luật thì thời hạn bắt đầu được tính từ ngày làm việc tiếp theo hoặc theo thông báo của Bên B (tùy trường hợp).', { sz: 21 })
      ], { before: 0, after: 65, line: 262, jc: 'both' }),
      wPara([
        wRun('2.2  ', { sz: 21 }),
        wRun('Địa điểm giao hàng: ', { sz: 21, b: true }),
        wRun(s.deliveryAddr || '', { sz: 21, b: true })
      ], { before: 0, after: 95, line: 262, jc: 'both' }),

      wPara(wRun('ĐIỀU 3: THANH TOÁN', { sz: 21, b: true, u: true }), { before: 40, after: 55, line: 260, keepNext: true }),
      wPara(wRun('3.1  Bên A sẽ thanh toán 100% Giá Sản Phẩm cho Bên B bằng các chuyển khoản vào tài khoản ngân hàng của Bên B sau khi Hợp Đồng được ký kết. Thông tin tài khoản ngân hàng của Bên B:', { sz: 21 }), { before: 0, after: 45, line: 262, jc: 'both' }),
      wPara(wRun(`-   Chủ tài khoản: ${HD_SELLER_DEFAULT.sigCompany}`, { sz: 21 }), { before: 0, after: 30, line: 258, left: 820, hanging: 240 }),
      wPara([wRun('-   Số tài khoản: ', { sz: 21 }), wRun(HD_SELLER_DEFAULT.account, { sz: 21, b: true })], { before: 0, after: 30, line: 258, left: 820, hanging: 240 }),
      wPara([wRun('-   Tại ngân hàng: ', { sz: 21 }), wRun(HD_SELLER_DEFAULT.bank, { sz: 21, b: true })], { before: 0, after: 30, line: 258, left: 820, hanging: 240 }),
      wPara([wRun('-   Địa chỉ ngân hàng: ', { sz: 21 }), wRun(HD_SELLER_DEFAULT.bankAddr, { sz: 21, b: true })], { before: 0, after: 55, line: 258, left: 820, hanging: 240 }),
      wPara(wRun('3.2  Xuất hóa đơn:', { sz: 21 }), { before: 0, after: 40, line: 262 }),
      wPara(wRun('a.    Giao hàng khu vực Hồ Chí Minh: Bên B trực tiếp giao hàng và xuất hóa đơn cho Bên A', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('b.    Giao hàng ở tỉnh: Bên B ủy quyền cho Chi nhánh của Bên B tại các tỉnh giao hàng và xuất hóa đơn cho Bên A.', { sz: 21 }), { before: 0, after: 90, line: 262, left: 360, hanging: 360, jc: 'both' }),

      wPara([wRun('ĐIỀU 4:', { sz: 21, b: true, u: true }), wRun(' CHÍNH SÁCH BẢO HÀNH, ĐỔI, TRẢ SẢN PHẨM VÀ HOÀN TIỀN', { sz: 21, b: true })], { before: 40, after: 55, line: 260, keepNext: true }),
      wPara(wRun('4.1  Sản Phẩm do Bên B cung cấp sẽ được bảo hành theo tiêu chuẩn của nhà sản xuất hoặc nhà phân phối. Sản phẩm sẽ được kích hoạt bảo hành ngay tại thời điểm Bên B xuất hóa đơn VAT cho Bên A.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('4.2  Chính sách bảo hành của nhà sản xuất hoặc nhà phân phối được đính kèm theo sản phẩm hoặc có thể tham khảo tại website của nhà sản xuất hoặc nhà phân phối;', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara([
        wRun('4.3  Nếu sản phẩm có áp dụng chính sách đổi trả hoặc hoàn tiền của Bên B vui lòng xem chính sách tại website ', { sz: 21 }),
        wRun('https://www.dienmayxanh.com/bao-hanh-doi-tra', { sz: 21, u: true }),
        wRun(' (hoặc ', { sz: 21 }),
        wRun('https://www.thegioididong.com/chinh-sach-bao-hanh-san-pham', { sz: 21, i: true, u: true }),
        wRun(' áp dụng tùy từng loại sản phẩm). Bên B bảo lưu quyền thay đổi các chính sách này tại từng thời điểm và không cần sự chấp thuận của Bên A.', { sz: 21 })
      ], { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('4.4  Cho mục đích bảo hành hoặc khiếu nại về Sản Phẩm Bên A liên hệ số điện thoại như được công khai tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/.', { sz: 21 }), { before: 0, after: 75, line: 262, jc: 'both' }),

      wPara([wRun('ĐIỀU 5:', { sz: 21, b: true, u: true }), wRun(' NGHĨA VỤ CÁC BÊN', { sz: 21, b: true })], { before: 30, after: 45, line: 260, keepNext: true }),
      wPara(wRun('5.1    Nghĩa vụ của Bên A:', { sz: 21, b: true }), { before: 0, after: 40, line: 260, keepNext: true }),
      wPara(wRun('a.    Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('b.    Thanh toán cho Bên A Giá Sản Phẩm và chi phí vật tư đúng và đầy đủ theo quy định Hợp Đồng này.', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('c.    Bên A đồng ý với chính sách thu thập thông tin và xử lý dữ liệu của Bên B theo các điều khoản và điều kiện đã được quy định tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),

      // Trang 3
      wPara(wRun('d.    Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.', { sz: 21 }), { before: 0, after: 55, line: 262, left: 360, hanging: 360, jc: 'both', pageBreakBefore: true }),
      wPara(wRun('5.2    Nghĩa vụ của Bên B', { sz: 21, b: true }), { before: 0, after: 45, line: 260, keepNext: true }),
      wPara(wRun('a.    Đảm bảo cung cấp Sản Phẩm mới 100%, đúng với quy cách, giá cả, thời gian giao hàng theo cam kết tại Điều 1 và Điều 2 Hợp Đồng này.', { sz: 21 }), { before: 0, after: 40, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('b.    Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.', { sz: 21 }), { before: 0, after: 40, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('c.    Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.', { sz: 21 }), { before: 0, after: 95, line: 262, left: 360, hanging: 360, jc: 'both' }),

      wPara([wRun('ĐIỀU 6:', { sz: 21, b: true, u: true }), wRun(' THỜI HẠN HỢP ĐỒNG', { sz: 21, b: true })], { before: 40, after: 50, line: 260, keepNext: true }),
      wPara(wRun('Hợp Đồng này tự động chấm dứt trong trường hợp sau:', { sz: 21 }), { before: 0, after: 45, line: 262, jc: 'both' }),
      wPara(wRun('6.1  Bên A không thực hiện nghĩa vụ thanh toán trong vòng 10 (mười) ngày làm việc kể từ Ngày Ký thì xem như Bên A không có nhu cầu mua hàng và Bên B không có nghĩa vụ giữ giá, hàng hóa cho Bên A. Khi đó, Hợp Đồng tự động chấm dứt. Trường hợp Bên A tiếp tục mua hàng thì Hai Bên phải ký lại Hợp Đồng mới; hoặc', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('6.2  Bên A đã thực hiện nghĩa vụ thanh toán: Hợp đồng được tự động chấm dứt sau khi Hai Bên hoàn thành các nghĩa vụ quy định tại Hợp Đồng. Riêng các điều khoản về bảo hành vẫn có hiệu lực cho đến khi hết thời hạn bảo hành theo quy định của nhà sản xuất hoặc nhà phân phối.', { sz: 21 }), { before: 0, after: 95, line: 262, jc: 'both' }),

      wPara([wRun('ĐIỀU 7:', { sz: 21, b: true, u: true }), wRun(' CAM KẾT CHỐNG THAM NHŨNG', { sz: 21, b: true })], { before: 40, after: 50, line: 260, keepNext: true }),
      wPara(wRun('7.1  Các bên cam kết tuân thủ luật pháp chống tham nhũng, không tham gia bất kỳ hành vi hối lộ, gian lận, tặng quà hoặc gợi ý tặng quà dưới bất kỳ hình thức nào cho nhân viên của bên kia nhằm đạt được lợi ích quá trình thực hiện hợp đồng. Nếu phát hiện vi phạm, bên bị vi phạm có quyền chấm dứt hợp đồng ngay lập tức, và bên vi phạm phải bồi thường mọi thiệt hại phát sinh.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('7.2  Bên Mua chỉ thanh toán số tiền đã được các bên thống nhất trong hợp đồng hoặc các văn bản thanh toán liên quan. Bên Mua chỉ thanh toán vào tài khoản của Bên Bán như trên và không được thanh toán vào bất kỳ tài khoản cá nhân/tổ chức nào khác.', { sz: 21 }), { before: 0, after: 95, line: 262, jc: 'both' }),

      wPara([wRun('ĐIỀU 8:', { sz: 21, b: true, u: true }), wRun(' CAM KẾT CHUNG', { sz: 21, b: true })], { before: 40, after: 50, line: 260, keepNext: true }),
      wPara(wRun('8.1  Hai Bên cam kết thực hiện đúng những điều ghi trên Hợp Đồng này. Mọi sự thay đổi trong Hợp Đồng này phải lập phụ lục hợp đồng và phải có chữ ký xác nhận của cả Hai Bên. Nếu một trong Hai Bên cố ý vi phạm các điều khoản của Hợp Đồng này sẽ phải chịu trách nhiệm về các hành vi vi phạm đó.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('8.2  Trong trường hợp xảy ra tranh chấp, hai bên cố gắng cùng nhau bàn bạc các biện pháp giải quyết trên tinh thần hòa giải, có thiện chí và hợp tác. Nếu vẫn không thể thống nhất cách giải quyết thì hai bên sẽ đưa vụ việc ra Tòa án có thẩm quyền giải quyết, toàn bộ chi phí xét xử do bên thua chịu.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('8.3  Hợp đồng này được lập thành 02 (hai) bản, mỗi bên giữ 01 (một) bản có giá trị pháp lý như nhau.', { sz: 21 }), { before: 0, after: 180, line: 262, jc: 'both' }),
      sigTable
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:footerReference w:type="default" r:id="rId2"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="720" w:right="850" w:bottom="720" w:left="850" w:header="425" w:footer="450" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="9CA3AF"/></w:pBdr>
      <w:tabs><w:tab w:val="left" w:pos="6900"/></w:tabs>
      <w:spacing w:before="0" w:after="0"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      <w:t xml:space="preserve">Pháp Chế_111124_TGDD_VN</w:t>
    </w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      <w:tab/>
    </w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      <w:t>1</w:t>
    </w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="45" w:line="260" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`;

    return buildStoreZipBytes([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/footer1.xml', data: footerXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  }

  async function exportHopDong2026Docx() {
    try {
      let logoBytes = null;
      if (hdActiveDocTab === 'tyctt') {
        const assets = await ensureTgddLogoAssets();
        logoBytes = assets.pngBytes;
      }
      const fileName = hdActiveDocTab === 'bbnt'
        ? buildBbntDocxFileName(hdState)
        : (hdActiveDocTab === 'bbtl'
          ? buildBbtlDocxFileName(hdState)
          : (hdActiveDocTab === 'tyctt' ? buildTycttDocxFileName(hdState) : buildHopDongDocxFileName(hdState)));
      const bytes = hdActiveDocTab === 'bbnt'
        ? buildBbntDocxUint8Array(hdState)
        : (hdActiveDocTab === 'bbtl'
          ? buildBbtlDocxUint8Array(hdState)
          : (hdActiveDocTab === 'tyctt' ? buildTycttDocxUint8Array(hdState, logoBytes) : buildHopDongDocxUint8Array(hdState)));
      const blob = new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (link.parentNode) link.parentNode.removeChild(link);
        try { URL.revokeObjectURL(url); } catch (e) { }
      }, 1500);
      if (typeof showToast === 'function') {
        showToast(`Đã xuất file ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không thể xuất file Word (.docx): ' + (err && err.message ? err.message : err), 'error');
      }
    }
  }

  function bindHopDong2026Events() {
    const ws = document.getElementById('hdWorkspaceRoot');
    const stackEl = document.getElementById('stHdPagesStack');

    const syncHdFilledClass = (el, val) => {
      if (!el) return;
      const filled = isTthhValueFilled(val);
      const td = typeof el.closest === 'function' ? el.closest('.hd-party-val.is-buyer-cell, .hd-prod-td') : null;
      if (td && td.classList) {
        if (td.dataset && td.dataset.hdRepCell === '1') {
          const repFilled = isTthhValueFilled(hdState.buyerRepName) || isTthhValueFilled(hdState.buyerRepRole);
          td.classList.toggle('is-filled', repFilled);
        } else {
          td.classList.toggle('is-filled', filled);
        }
      }
      if (el.classList && (el.classList.contains('hd-inline-input') || el.classList.contains('hd-inline-textarea') || el.classList.contains('hd-buyer-field'))) {
        el.classList.toggle('is-filled', filled);
      }
    };

    const syncHdFieldAcrossViews = (key, val, sourceEl) => {
      if (!ws) return;
      ws.querySelectorAll(`[data-hd-form-field="${key}"], [data-hd-doc-field="${key}"]`).forEach(el => {
        if (el !== sourceEl && el.value !== val) {
          el.value = val;
          if (el.tagName === 'TEXTAREA' && el.classList.contains('hd-inline-textarea')) {
            autoResizeTthhTextarea(el);
          }
        }
        syncHdFilledClass(el, val);
      });

      if (stackEl) {
        if (key === 'signYear') {
          const yrSpan = stackEl.querySelector('[data-hd-sync="signYearText"]');
          if (yrSpan) yrSpan.textContent = val || '2026';
        } else if (key === 'buyerName') {
          const sigEl = stackEl.querySelector('[data-hd-sync="sigBuyerName"]');
          if (sigEl) {
            sigEl.innerHTML = isTthhValueFilled(val)
              ? escapeHtml(String(val).toUpperCase())
              : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên Bên Mua)</span>';
          }
        } else if (key === 'buyerRepName') {
          const sigEl = stackEl.querySelector('[data-hd-sync="sigBuyerRepName"]');
          if (sigEl) {
            sigEl.innerHTML = isTthhValueFilled(val)
              ? escapeHtml(String(val).toUpperCase())
              : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên đại diện)</span>';
          }
        } else if (key === 'buyerRepRole') {
          const sigEl = stackEl.querySelector('[data-hd-sync="sigBuyerRepRole"]');
          if (sigEl) {
            sigEl.innerHTML = isTthhValueFilled(val)
              ? escapeHtml(String(val).toUpperCase())
              : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Chức vụ)</span>';
          }
        }

        if (hdActiveDocTab === 'bbnt' || hdActiveDocTab === 'bbtl' || hdActiveDocTab === 'tyctt') {
          const d = getTycttDerivedValues(hdState);
          const setBbntHtml = (k, html) => {
            const el = stackEl.querySelector(`[data-bbnt-sync="${k}"]`);
            if (el) el.innerHTML = html;
          };
          const phVal = (v, ph, ml) => (
            isTthhValueFilled(v)
              ? (ml ? escapeTthhMultiline(v) : escapeHtml(v))
              : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`
          );
          setBbntHtml('docNo', d.docNoHtml);
          setBbntHtml('refContract', d.refContractHtml);
          setBbntHtml('handOverDate', d.handOverDate ? escapeHtml(d.handOverDate) : '');
          setBbntHtml('dateLine', d.dateHtml);
          setBbntHtml('tycttDate', escapeHtml(d.letterDateText));
          setBbntHtml('tycttYear', escapeHtml(d.yearStr));
          setBbntHtml('buyerName', phVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', false));
          setBbntHtml('buyerAddr', phVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', true));
          setBbntHtml('buyerTax', phVal(d.buyerTax, '(Đồng bộ Mã số thuế)', false));
          setBbntHtml('buyerRepName', phVal(d.buyerRepName, '(Đồng bộ Đại diện bởi)', false));
          setBbntHtml('buyerRepRole', phVal(d.buyerRepRole, '(Đồng bộ Chức vụ)', false));
          setBbntHtml('sigBuyerRep', phVal(d.buyerRepName, '(Đồng bộ Đại diện Bên A)', false));
          setBbntHtml('totalMoney', phVal(d.totalMoneyText, '(Đồng bộ Tổng tiền từ Hợp Đồng)', false));
          setBbntHtml('tycttWords', phVal(d.wordsWithDot, '(Đồng bộ Tổng giá bằng chữ)', false));
          applyHopDongPreviewScale();
        }
      }
    };

    const syncHdCalculatedTotals = (changedRowIdx) => {
      if (!stackEl) return;
      if (typeof changedRowIdx === 'number' && hdState.rows[changedRowIdx]) {
        const amtInput = stackEl.querySelector(`[data-hd-row="${changedRowIdx}"][data-hd-col="amountOverride"]`);
        if (amtInput && document.activeElement !== amtInput) {
          const disp = getHopDongRowAmountDisplay(hdState.rows[changedRowIdx]);
          amtInput.value = disp;
          syncHdFilledClass(amtInput, disp);
        }
      }
      const sum = computeHopDongSummary(hdState);
      const preEl = stackEl.querySelector('[data-hd-sum="preTax"]');
      const vatEl = stackEl.querySelector('[data-hd-sum="vatAmount"]');
      const totEl = stackEl.querySelector('[data-hd-sum="totalInclVat"]');
      if (preEl) preEl.textContent = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
      if (vatEl) vatEl.textContent = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
      if (totEl) totEl.textContent = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';

      const wordsEl = stackEl.querySelector('[data-hd-doc-field="amountWordsOverride"]');
      if (wordsEl && document.activeElement !== wordsEl && !isTthhValueFilled(hdState.amountWordsOverride)) {
        wordsEl.value = sum.words;
        syncHdFilledClass(wordsEl, sum.words);
        autoResizeTthhTextarea(wordsEl);
      }
    };

    const handleFieldChange = (el) => {
      if (!el || !el.dataset) return;
      const key = el.dataset.hdFormField || el.dataset.hdDocField;
      if (key && (key in hdState)) {
        const val = el.value;
        hdState[key] = val;
        hdState.updatedDate = formatHopDongTodayStr();
        saveHopDongState();
        syncHdFieldAcrossViews(key, val, el);
        updateHopDongSyncBannerUi();
        if (el.tagName === 'TEXTAREA' && el.classList.contains('hd-inline-textarea')) {
          autoResizeTthhTextarea(el);
          applyHopDongPreviewScale();
        }
        return;
      }

      if (typeof el.dataset.hdRow !== 'undefined' && el.dataset.hdCol) {
        const rowIdx = parseInt(el.dataset.hdRow, 10);
        const colKey = el.dataset.hdCol;
        if (isNaN(rowIdx) || !hdState.rows[rowIdx]) return;
        let val = el.value;
        if (el.dataset.hdNum === 'money') {
          const prevPos = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
          const formatted = formatHopDongDots(val);
          if (formatted !== val) {
            el.value = formatted;
            if (typeof el.setSelectionRange === 'function') {
              const nextPos = computeCaretAfterDotFormat(val, formatted, prevPos);
              try { el.setSelectionRange(nextPos, nextPos); } catch (err) { }
            }
          }
          val = formatted;
        }
        hdState.rows[rowIdx][colKey] = val;
        hdState.updatedDate = formatHopDongTodayStr();
        if (colKey === 'qty' || colKey === 'unitPrice') {
          hdState.rows[rowIdx].amountOverride = '';
          hdState.amountWordsOverride = '';
          syncHdCalculatedTotals(rowIdx);
        } else if (colKey === 'amountOverride') {
          hdState.amountWordsOverride = '';
          syncHdCalculatedTotals(rowIdx);
        }
        syncHdFilledClass(el, val);
        updateHopDongSyncBannerUi();
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyHopDongPreviewScale();
        }
        saveHopDongState();
      }
    };

    if (ws) {
      ws.addEventListener('input', (e) => {
        const el = e && e.target ? e.target : null;
        if (!el || !el.dataset) return;
        if (el.dataset.hdFormField || el.dataset.hdDocField || (typeof el.dataset.hdRow !== 'undefined' && el.dataset.hdCol)) {
          handleFieldChange(el);
        }
      });

      ws.addEventListener('change', (e) => {
        const el = e && e.target ? e.target : null;
        if (!el || !el.dataset) return;
        if (el.tagName === 'SELECT' && (el.dataset.hdFormField || el.dataset.hdDocField)) {
          handleFieldChange(el);
        }
      });
    }

    if (stackEl) {
      stackEl.addEventListener('click', (e) => {
        const target = e && e.target ? e.target : null;
        if (!target) return;
        const rowBtn = typeof target.closest === 'function' ? target.closest('[data-hd-row-action]') : null;
        if (rowBtn && rowBtn.dataset) {
          e.stopPropagation();
          const act = rowBtn.dataset.hdRowAction;
          const idx = parseInt(rowBtn.dataset.hdRowIdx, 10);
          if (act === 'add-after') insertHopDongRowAt(idx);
          else if (act === 'delete-row') deleteHopDongRowAt(idx);
          return;
        }
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
        const cell = typeof target.closest === 'function' ? target.closest('.hd-party-val.is-buyer-cell, .hd-prod-td') : null;
        if (cell) {
          const inp = cell.querySelector('input, textarea');
          if (inp && typeof inp.focus === 'function') inp.focus();
        }
      });
    }

    const vatWrap = document.getElementById('hdVatPills');
    if (vatWrap) {
      vatWrap.addEventListener('click', (e) => {
        const btn = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-hd-vat]') : null;
        if (!btn) return;
        const rate = parseInt(btn.dataset.hdVat, 10);
        if (rate === 0 || rate === 8 || rate === 10) {
          hdState.vatRate = rate;
          hdState.amountWordsOverride = '';
          hdState.updatedDate = formatHopDongTodayStr();
          saveHopDongState();
          syncHopDongFormInputsFromState();
          syncHdCalculatedTotals();
          updateHopDongSyncBannerUi();
        }
      });
    }

    const btnToday = document.getElementById('hdBtnFillToday');
    if (btnToday) {
      btnToday.addEventListener('click', () => {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = String(now.getFullYear());
        hdState.signDay = dd;
        hdState.signMonth = mm;
        hdState.signYear = yyyy;
        saveHopDongState();
        syncHdFieldAcrossViews('signDay', dd, null);
        syncHdFieldAcrossViews('signMonth', mm, null);
        syncHdFieldAcrossViews('signYear', yyyy, null);
      });
    }

    const btnCopyAddr = document.getElementById('hdBtnCopyBuyerAddr');
    if (btnCopyAddr) {
      btnCopyAddr.addEventListener('click', () => {
        const raw = String(hdState.buyerAddr || '').trim();
        if (!raw) {
          if (typeof showToast === 'function') showToast('Hãy nhập Trụ sở đăng ký của Bên Mua trước', 'info');
          return;
        }
        const prefixed = /^tại địa chỉ\s*:/i.test(raw) ? raw : `Tại địa chỉ: ${raw}`;
        hdState.deliveryAddr = prefixed;
        saveHopDongState();
        syncHdFieldAcrossViews('deliveryAddr', prefixed, null);
        applyHopDongPreviewScale();
      });
    }

    const docTabsWrap = document.getElementById('stHdDocTabs');
    if (docTabsWrap) {
      docTabsWrap.addEventListener('click', (e) => {
        const btn = e && e.target && typeof e.target.closest === 'function'
          ? e.target.closest('[data-hd-doc-tab]')
          : null;
        if (!btn || !btn.dataset) return;
        setHopDongActiveDocTab(btn.dataset.hdDocTab);
      });
    }

    const btnAdd = document.getElementById('stHdBtnAddRow');
    if (btnAdd) btnAdd.addEventListener('click', () => insertHopDongRowAt());

    const btnDel = document.getElementById('stHdBtnDelRow');
    if (btnDel) btnDel.addEventListener('click', () => deleteHopDongRowAt());

    const btnReset = document.getElementById('stHdBtnReset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        hdState = createDefaultHopDongState();
        saveHopDongState();
        renderHopDong2026Tab();
      });
    }

    const btnZoom = document.getElementById('stHdBtnZoom');
    if (btnZoom) {
      btnZoom.addEventListener('click', () => {
        hdMobileZoom = !hdMobileZoom;
        syncDocZoomBtnUi('stHdBtnZoom', hdMobileZoom);
        applyHopDongPreviewScale();
        const stg = document.getElementById('stHdPreviewStage');
        if (stg) stg.scrollLeft = 0;
      });
    }

    const btnDocx = document.getElementById('stHdBtnExportDocx');
    if (btnDocx) btnDocx.addEventListener('click', exportHopDong2026Docx);

    const btnPdf = document.getElementById('stHdBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportHopDong2026Pdf);

    const btnPrint = document.getElementById('stHdBtnPrint');
    if (btnPrint) btnPrint.addEventListener('click', printHopDong2026A4);
  }

  let gsInitialized = false;

  function initStickerGalleryAndGiaSoc() {
    if (gsInitialized) return;
    gsInitialized = true;
    cleanupLegacyStickerStorage();
    loadGsState('giasoc');
    loadShipState();
    loadTthhState();
    loadBaoGiaState();
    loadHopDongState();
    applyVariantUiChrome();
    bindGalleryHubEvents();
    bindGsEvents();
    bindShipEvents();
    bindTthhEvents();
    bindBaoGiaEvents();
    bindHopDong2026Events();
    bindHeaderActionsAutoHide();
    updateGsSummaryStats();
    renderShipTab();
    renderTthhTab();
    renderBaoGiaTab();
    renderHopDong2026Tab();
    setHubGroupFilter('all');
    openStickerView(window.__PHANCA_INITIAL_DIRECT_TAB === 'lottery' ? 'lottery' : 'gallery');

    // Đồng bộ lại trạng thái checkbox/preview khi Safari/Chrome/Firefox khôi phục trang từ BFCache
    window.addEventListener('pageshow', (e) => {
      if (e && e.persisted) {
        loadGsState(activeVariantId);
        applyVariantUiChrome();
        updateGsSummaryStats();
        if (GS_VARIANTS[activeView]) renderGiaSocTab();
      }
    });
  }

  if (document.readyState === 'loading' || typeof document.readyState === 'undefined') {
    document.addEventListener('DOMContentLoaded', initStickerGalleryAndGiaSoc);
  } else {
    initStickerGalleryAndGiaSoc();
  }

  window.STICKER_A4_STANDARD = STICKER_A4_STANDARD;

  window.StickerGalleryHub = {
    openView: openStickerView,
    getActiveView: () => activeView,
    getActiveVariant: () => activeVariantId,
    setHubGroupFilter,
    getActiveHubGroup: () => activeHubGroup
  };

  window.ShipLabelStickerModule = {
    getState: () => Object.assign({}, shipState),
    setFields: (patch) => {
      if (patch && typeof patch === 'object') {
        if (typeof patch.fromStore === 'string') shipState.fromStore = patch.fromStore;
        if (typeof patch.invoiceNo === 'string') shipState.invoiceNo = patch.invoiceNo;
        if (typeof patch.toStore === 'string') shipState.toStore = patch.toStore;
        if (typeof patch.dateStr === 'string') shipState.dateStr = patch.dateStr;
        if (typeof patch.qty !== 'undefined') shipState.qty = clampInt(patch.qty, 1, 100, 1);
        saveShipState();
        renderShipTab();
      }
    },
    buildShipLabelHtml,
    buildShipPrintPagesHtml,
    parseShipStoreText,
    fitShipSingleLineTexts,
    renderShipTab,
    printShipLabelsA4
  };

  window.BienBanTthhModule = {
    getState: () => JSON.parse(JSON.stringify(tthhState)),
    setState: (next) => {
      if (next && typeof next === 'object') {
        tthhState = Object.assign(createDefaultTthhState(), next);
        if (!Array.isArray(tthhState.rows) || !tthhState.rows.length) {
          tthhState.rows = [createEmptyTthhRow(), createEmptyTthhRow()];
        }
        saveTthhState();
        renderTthhTab();
      }
    },
    buildTthhEditorHtml,
    buildTthhPrintHtml,
    capitalizeTthhText,
    insertTthhRowAt,
    deleteTthhRowAt,
    renderTthhTab,
    applyTthhPreviewScale,
    printTthhA4
  };

  window.BaoGiaModule = {
    getState: () => JSON.parse(JSON.stringify(baoGiaState)),
    setState: (next) => {
      if (next && typeof next === 'object') {
        baoGiaState = Object.assign(createDefaultBaoGiaState(), next);
        if (!Array.isArray(baoGiaState.rows) || !baoGiaState.rows.length) {
          baoGiaState.rows = [createBaoGiaRow('product', '1')];
        }
        saveBaoGiaState();
        renderBaoGiaTab();
      }
    },
    computeBaoGiaRowAmount,
    computeBaoGiaTotal,
    formatBaoGiaCommas,
    buildBaoGiaEditorHtml,
    buildBaoGiaPrintHtml,
    buildBaoGiaFileBaseName,
    insertBaoGiaRowAt,
    deleteBaoGiaRowAt,
    cycleBaoGiaRowStyle,
    renderBaoGiaTab,
    applyBaoGiaPreviewScale,
    printBaoGiaA4,
    exportBaoGiaPdf
  };

  window.HopDong2026Module = {
    getState: () => JSON.parse(JSON.stringify(hdState)),
    setState: (next) => {
      if (next && typeof next === 'object') {
        hdState = Object.assign(createDefaultHopDongState(), next);
        if (!Array.isArray(hdState.rows) || !hdState.rows.length) {
          hdState.rows = [createHopDongRow('01'), createHopDongRow(''), createHopDongRow('')];
        }
        saveHopDongState();
        renderHopDong2026Tab();
      }
    },
    computeHopDongRowAmount,
    computeHopDongSummary,
    numberToVietnameseVndWords,
    formatHopDongDots,
    buildHopDongEditorHtml,
    buildHopDongPrintPagesHtml,
    buildHopDongPrintStyleCss,
    buildHopDongFileBaseName,
    buildHopDongDocxFileName,
    buildHopDongDocxUint8Array,
    setActiveDocTab: setHopDongActiveDocTab,
    getActiveDocTab: () => hdActiveDocTab,
    buildBbntEditorHtml,
    buildBbntPrintHtml,
    buildBbntFileBaseName,
    buildBbntDocxFileName,
    buildBbntDocxUint8Array,
    buildBbtlEditorHtml,
    buildBbtlPrintHtml,
    buildBbtlFileBaseName,
    buildBbtlDocxFileName,
    buildBbtlDocxUint8Array,
    buildTycttEditorHtml,
    buildTycttPrintHtml,
    buildTycttFileBaseName,
    buildTycttDocxFileName,
    buildTycttDocxUint8Array,
    updateHopDongSyncBannerUi,
    insertHopDongRowAt,
    deleteHopDongRowAt,
    renderHopDong2026Tab,
    applyHopDongPreviewScale,
    printHopDong2026A4,
    exportHopDong2026Pdf,
    exportHopDong2026Docx
  };

  window.GiaSocStickerModule = {
    getState: () => Object.assign({}, gsState, {
      sizeByLayout: Object.assign({}, gsState.sizeByLayout),
      slotOverrides: JSON.parse(JSON.stringify(gsState.slotOverrides || {}))
    }),
    getActiveVariant: () => activeVariantId,
    getActiveSizeMm: getGsActiveSizeMm,
    getActiveEditSlot: () => activeEditSlot,
    getEffectiveSlotState,
    getInlineHotspotsForVariant,
    openInlineFieldEditor,
    commitInlineFieldEditor,
    openSlotEditor,
    closeSlotEditor,
    setSlotFields,
    resetSlotOverride,
    resetAllSlotOverrides,
    applyCurrentSlotToAll,
    setFields: (patch) => {
      if (patch && typeof patch === 'object') {
        const nextPatch = Object.assign({}, patch);
        if (typeof nextPatch.oldPriceText === 'string') {
          nextPatch.oldPriceText = formatPriceWithDots(nextPatch.oldPriceText);
        }
        if (typeof nextPatch.priceText === 'string') {
          nextPatch.priceText = formatPriceWithDots(nextPatch.priceText);
        }
        if (typeof nextPatch.laptopTopPrice === 'string') {
          nextPatch.laptopTopPrice = formatPriceWithDots(nextPatch.laptopTopPrice);
        }
        if (typeof nextPatch.perPage !== 'undefined') {
          nextPatch.perPage = normalizePerPageForVariant(nextPatch.perPage);
        }
        Object.assign(gsState, nextPatch);
        if (('oldPriceText' in nextPatch || 'priceText' in nextPatch) && !('phonePct' in nextPatch)) {
          syncAutoPhonePctForMaster();
        }
        if (activeEditSlot !== null && activeEditSlot >= normalizePerPageForVariant(gsState.perPage)) {
          activeEditSlot = null;
        }
        saveGsState();
        renderSlotEditorPanel();
        renderGiaSocTab();
      }
    },
    formatPriceWithDots,
    computeDiscountPercentLabel,
    ensureGiaSocDataUrl,
    resolveSlotImagesForPage,
    buildGsA4PageHtml,
    renderGiaSocTab,
    printGiaSocA4,
    exportGiaSocPdf,
    downloadGiaSocPng
  };
})();
