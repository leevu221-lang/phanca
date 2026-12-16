// ==========================================================================
// TAB 5: SP ĐẶC QUYỀN — IN STICKER BỐ CỤC A4 (6 STICKER / TRANG: 2×3)
// Isolated module; does not modify Schedule / Flyer / 8NTTT / Lottery tabs.
// ==========================================================================

(function () {
  'use strict';

  const SP_STORAGE_KEY = 'phanca_special_sticker_v1';
  const SP_PER_PAGE = 6;
  const SP_A4_W = 794;
  const SP_A4_H = 1123;

  // Danh sách đầy đủ sản phẩm SP ĐẶC QUYỀN (Lưu ý: cột quy cách chỉ dùng để lọc tìm,
  // trên sticker CHỈ hiển thị duy nhất TÊN SẢN PHẨM theo đúng yêu cầu)
  const RAW_DEFAULT_PRODUCTS = [
    // --- TỦ LẠNH ---
    ['Tủ lạnh Aqua AQR-B360MA(WSL)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-M536XA(WGB)', '400L-500L'],
    ['Tủ lạnh Aqua AQR-T300FA(WFB)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-B310MA(FB)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-M536XA(WSL)', '400L-500L'],
    ['Tủ lạnh Aqua AQR-TA546FA(WGL)U1', '400L-500L'],
    ['Tủ lạnh Aqua AQR-T410FA(WGB)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-T380FA(WGB)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-B390MA(WSL)', '200L-400L'],
    ['Tủ lạnh AQUA AQR-T265FA(WFB)', '200L-400L'],
    ['Tủ lạnh AQUA AQR-MA600XA(WGL)U1', 'Trên 500L'],
    ['Tủ lạnh AQUA AQR-TA518FA(WSL)', '400L-500L'],
    ['Tủ lạnh AQUA AQR-M600XA(WGB)', 'Trên 500L'],
    ['Tủ lạnh AQUA AQR-MA600XA(WGC)U1', 'Trên 500L'],
    ['Tủ lạnh AQUA AQR-S682XA(WGB)', 'Trên 500L'],
    ['Tủ lạnh AQUA AQR-S682XA(WFS)', 'Trên 500L'],
    ['Tủ lạnh AQUA AQR-M600XA(WGC)', 'Trên 500L'],
    ['Tủ lạnh AQUA AQR-S633XA(WSL)', 'Trên 500L'],
    ['Tủ lạnh Aqua AQR-T305FA(WLB)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-T388FA(WGB)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-T418FA(WGC)', '200L-400L'],
    ['Tủ lạnh Aqua AQR-M535XA(WGB)', '400L-500L'],
    ['Tủ lạnh Aqua AQR-MA535XA(WGC)U1', '400L-500L'],
    ['Tủ lạnh Multi Inverter 415 lít Funiki HR M8415SB', '400L-500L'],
    ['Tủ lạnh Multi Inverter 415 lít Funiki HR M8415SS', '400L-500L'],
    ['Tủ lạnh Multi Inverter 503 lít Funiki HR M8503TB', 'Trên 500L'],
    ['Tủ lạnh SBS Inverter 430 lít Funiki HR SS8430SDG', '400L-500L'],
    ['Tủ lạnh SBS Inverter 535 lít Funiki HR SS8535SDG', 'Trên 500L'],
    ['Tủ lạnh SBS Inverter 535 lít Funiki HR SS8535TDG', 'Trên 500L'],
    ['Tủ lạnh Hisense HR05DB', 'Dưới 200L'],
    ['Tủ lạnh Hisense HR09DB', 'Dưới 200L'],
    ['Tủ lạnh Hitachi HRSN9563DDXVN', 'Trên 500L'],
    ['Tủ lạnh Hitachi HRSN9563DWDXVN', 'Trên 500L'],
    ['Tủ lạnh Hitachi HRSN9563DWGBVN', 'Trên 500L'],
    ['Tủ lạnh LG LTD37BLM', '200L-400L'],
    ['Tủ lạnh LG LTD33BLM', '200L-400L'],
    ['Tủ lạnh LG LTD31BLM', '200L-400L'],
    ['Tủ lạnh LG LTB31BLM', '200L-400L'],
    ['Tủ lạnh LG GN-D392BLA', '200L-400L'],
    ['Tủ lạnh LG LTB33BLMA', '200L-400L'],
    ['Tủ lạnh LG LTB33BLG', '200L-400L'],
    ['Tủ lạnh LG LFD58BLMAI', 'Trên 500L'],
    ['Tủ lạnh LG LFD58BLMA', 'Trên 500L'],
    ['Tủ lạnh LG LTB31BLMA', '200L-400L'],
    ['Tủ lạnh Panasonic NR-BX471GPKV', '400L-500L'],
    ['Tủ lạnh Panasonic NR-DZ601VGKV', 'Trên 500L'],
    ['Tủ lạnh Panasonic NR-TX461GPKV', '400L-500L'],
    ['Tủ lạnh Samsung RT20HAR8DBU/SV', '200L-400L'],
    ['Tủ lạnh Samsung RT22M4032BU/SV', '200L-400L'],
    ['Tủ lạnh Samsung RT22M4032BY/SV', '200L-400L'],
    ['Tủ lạnh Samsung RT25M4032BU/SV', '200L-400L'],
    ['Tủ lạnh Samsung RB27N4010BU/SV', '200L-400L'],
    ['Tủ lạnh Samsung RB30N4190BY/SV', '200L-400L'],
    ['Tủ lạnh Samsung RB30N4190BU/SV', '200L-400L'],
    ['Tủ lạnh Samsung RB27N4190BU/SV', '200L-400L'],
    ['Tủ lạnh Toshiba Inverter 474 lít GR-RF611WI-PGV(22)-XK', '400L-500L'],
    ['Tủ lạnh Toshiba GR-B22VU(UKG)', 'Dưới 200L'],
    ['Tủ lạnh Toshiba GR-RT535WE-PMV(06)-MG', '400L-500L'],
    ['Tủ lạnh Toshiba GR-RF900WI-PMV(06)-MG', 'Trên 500L'],
    ['Tủ lạnh Toshiba GR-RS910WI-PMV(06)-MG', 'Trên 500L'],
    ['Tủ lạnh Toshiba GR-RS600WI-PMV(37)-SG', '400L-500L'],
    ['Tủ lạnh Toshiba GR-RT559WE-PMV(58)-MM', '400L-500L'],
    ['Tủ lạnh Toshiba GR-RT535WEA-PMV(06)-MG', '400L-500L'],
    ['Tủ lạnh Toshiba GR-RF606WI-PMV(60)-AG', '400L-500L'],
    ['Tủ Lạnh Samsung RB27N4020B1/SV', '200L-400L'],
    ['Tủ Lạnh Samsung RB27N4020S9/SV', '200L-400L'],
    ['Tủ Lạnh Samsung RB30N4190B1/SV', '200L-400L'],
    ['Tủ Lạnh Samsung RB30N4190S9/SV', '200L-400L'],
    ['Tủ lạnh Toshiba GR-RF680WI-PGV(D4)', 'Trên 500L'],
    ['Tủ lạnh Toshiba GR-RF681WI-PGV(D4)', 'Trên 500L'],
    ['Tủ lạnh Haier HM829AWMBVNU1', 'Trên 500L'],
    ['Tủ lạnh Haier HM650AGWVNU1', 'Trên 500L'],
    ['Tủ lạnh Haier HM650AGLVNU1', 'Trên 500L'],
    ['Tủ lạnh Haier HM610AGBVNU1', 'Trên 500L'],
    ['Tủ lạnh Haier HM829ASWMBVNU1', 'Trên 500L'],
    ['Tủ lạnh Haier HM800ASWMBVNU1', 'Trên 500L'],
    ['Tủ lạnh Haier HM720AGWVNU1', 'Trên 500L'],
    ['Tủ lạnh Panasonic NR-DZ601YGKV', 'Trên 500L'],
    ['Tủ lạnh Panasonic 420 lít NR-BX471XGKV', '400L-500L'],
    ['Tủ lạnh Toshiba GR-RS601WE-PMV(06)-MG', '400L-500L'],
    ['Tủ lạnh Toshiba GR-RF608WI-PMV(50)', '400L-500L'],
    ['Tủ lạnh Hisense HR09DW', 'Dưới 200L'],
    ['Tủ lạnh LG T39SV', '200L-400L'],
    ['Tủ lạnh LG T33SV2', '200L-400L'],
    ['Tủ lạnh LG F61BMD', 'Trên 500L'],
    ['Tủ lạnh LG LFB58BLMA', 'Trên 500L'],
    ['Tủ lạnh Midea MDRD142FGA50VN', 'Dưới 200L'],
    ['Tủ lạnh Midea MDRD86FGA50VN', 'Dưới 200L'],
    ['Tủ lạnh Midea MDRF550FGG28VN', '400L-500L'],
    ['Tủ lạnh Midea MDRF633MIF22VN', '400L-500L'],
    ['Tủ lạnh Midea MDRS710FGG28VN', 'Trên 500L'],
    ['Tủ lạnh Midea MDRT346MTB28VN', '200L-400L'],

    // --- MÁY GIẶT ---
    ['Máy giặt Aqua AQW-DR110JT BK', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AW11-B4959U1K B', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AW11-BP4959U1K B', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AW11-BP4657M B', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AW11-BD4657U1M GN', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AW11-BD4377U1L GN', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AW11-B4377U1L GN', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AWM11-BSR1K BU', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AWM11-B2158L B', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AWM11-B316L B', 'Từ 11kg trở lên'],
    ['Máy giặt Aqua AWM13-B2158L B', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HWM110-B2698B', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HWM120-B2698B', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HWM130-B2698B', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HWM140-B2698B', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HWM150-B2698B', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HWM160-B2698B', 'Từ 11kg trở lên'],
    ['Máy giặt Electrolux EWF1142R9SC', 'Từ 11kg trở lên'],
    ['Máy giặt Electrolux EWF1143R7SC', 'Từ 11kg trở lên'],
    ['Máy giặt Electrolux EWF1143R7WC', 'Từ 11kg trở lên'],
    ['Máy giặt Electrolux 11kg EWF1124D3EC', 'Từ 11kg trở lên'],
    ['Máy giặt Electrolux EWF1143P5SC', 'Từ 11kg trở lên'],
    ['Máy giặt Electrolux EWF1243P5SC', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HW110-BD14387GNU1', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HW120-BD14387GNU1', 'Từ 11kg trở lên'],
    ['Máy giặt sấy Haier HWD240-BD12LU1L GN', 'Từ 11kg trở lên'],
    ['Máy giặt sấy Haier HWD140-BD14LCU1L GN', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HW100-BD14387GNU1', 'Từ 10- dưới 11kg'],
    ['Máy giặt Haier HW100-B14387GNU1', 'Từ 10- dưới 11kg'],
    ['Máy giặt Haier HW140-BD14697WU1', 'Từ 11kg trở lên'],
    ['Máy giặt sấy Haier HWD140-BD14387GNU1', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HW140-BD14387GNU1', 'Từ 11kg trở lên'],
    ['Máy giặt Haier HW180-BD14387GNU1', 'Từ 11kg trở lên'],
    ['Máy giặt sấy Haier HWD180-BD14387GNU1', 'Từ 11kg trở lên'],
    ['Máy giặt Hisense WFQP8523BT', 'Từ 7kg-9kg'],
    ['Máy giặt Hisense WTZQ8012UT', 'Từ 7kg-9kg'],
    ['Máy giặt Hisense WT80F30', 'Từ 7kg-9kg'],
    ['Máy giặt Hisense WT90F30', 'Từ 7kg-9kg'],
    ['Máy giặt sấy Hisense WD90N1Y', 'Từ 7kg-9kg'],
    ['Máy giặt Hisense WF95I122VKP', ''],
    ['Máy giặt Hisense WT140F50', ''],
    ['Máy giặt Hisense WF140I142VKM', ''],
    ['Máy giặt sấy Hisense WD140I142VKM', ''],
    ['Máy giặt LG T2512VBTB', 'Từ 11kg trở lên'],
    ['Máy giặt LG T2314DX5G', 'Từ 11kg trở lên'],
    ['Máy giặt LG FX1413S3KA', 'Từ 11kg trở lên'],
    ['Máy giặt LG T2313DX5N', 'Từ 11kg trở lên'],
    ['Máy giặt LG FX1411N5S', 'Từ 11kg trở lên'],
    ['Máy giặt LG FX1411N5G', 'Từ 11kg trở lên'],
    ['Máy giặt LG FX1411N5W', 'Từ 11kg trở lên'],
    ['Máy giặt LG FX1413S5G', 'Từ 11kg trở lên'],
    ['Máy giặt sấy LG FX1413R3KA', 'Từ 11kg trở lên'],
    ['Máy giặt sấy LG FX1411D5G', 'Từ 11kg trở lên'],
    ['Máy giặt LG TK2110NKMO', 'Từ 10 kg -dưới 11kg'],
    ['Máy giặt LG FX1411N5WB', 'Từ 11kg trở lên'],
    ['Máy giặt Panasonic NA-V10FA1LVT', 'Từ 10- dưới 11kg'],
    ['Máy giặt Panasonic NA-V115FA1LV', 'Từ 11kg trở lên'],
    ['Máy giặt Panasonic NA-V90FA1LVT', 'Từ 9-dưới 10kg'],
    ['Máy giặt Panasonic NA-20VDG1BVT', 'Từ 10- dưới 11kg'],
    ['Máy giặt Panasonic NA-20VDR1BVT', 'Từ 10- dưới 11kg'],
    ['Máy giặt Panasonic NA-FJ100X1DV', 'Từ 10- dưới 11kg'],
    ['Máy giặt Panasonic NA-FJ90X1DV', 'Từ 9-dưới 10kg'],
    ['Máy giặt Panasonic NA-FJ95X1BV', 'Từ 9-dưới 10kg'],
    ['Máy giặt sấy Panasonic NA-S20DG1BVT', 'Từ 10- dưới 11kg'],
    ['Máy giặt Panasonic NA-18VDC1BVT', 'Từ 9-dưới 10kg'],
    ['Máy giặt Panasonic NA-20VDC1BVT', 'Từ 10- dưới 11kg'],
    ['Máy giặt Samsung WW95TA046AX/SV', 'Từ 9-dưới 10kg'],
    ['Máy giặt Samsung WW10DB7U34GBSV', 'Từ 10- dưới 11kg'],
    ['Máy giặt Samsung WW10DG6U34LBSV', 'Từ 10- dưới 11kg'],
    ['Máy giặt Samsung WW10DG6U34LESV', 'Từ 10- dưới 11kg'],
    ['Máy giặt sấy Toshiba TWD-T21BU140UWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba AW-DUK1300KV MK', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T21BU110UWV(MG)', 'Từ 10- dưới 11kg'],
    ['Máy giặt Toshiba TW-T21BU130UWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T21BU140UWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T25BZP140MWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt sấy Toshiba TWD-T25BZP140MWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba AW-T26D1300TV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T33B140UWV(MK)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba AW-DK1300KV(MK)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T33B130UWV(MK)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba AW-T06D1300KV(SG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T31B110UWV(MG)', ''],
    ['Máy giặt Toshiba TW-T31B130UWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Toshiba TW-T31B140UWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt sấy Toshiba TWD-T31B140UWV(MG)', 'Từ 11kg trở lên'],
    ['Máy giặt Midea MA200W130', ''],
    ['Máy giặt Midea MA512W120', ''],
    ['Máy giặt Midea MA512W130', ''],
    ['Máy giặt Midea MF200W95', ''],
    ['Máy giặt Midea MF200W105', ''],
    ['Máy giặt Midea MF205W130', ''],

    // --- MÁY LẠNH ---
    ['Máy Lạnh AQUA AQA-RV10QA3', '1 HP'],
    ['Máy Lạnh AQUA AQA-RV13QA3', '1.5 HP'],
    ['Máy Lạnh AQUA AQA-RV18QE', '2 HP'],
    ['Máy lạnh AQUA AQA-RV10QA5', '1 HP'],
    ['Máy lạnh AQUA AQA-RV13QA5', '1.5 HP'],
    ['Máy lạnh Daikin ATKB25YVMV', '1 HP'],
    ['Máy lạnh Daikin ATKB35YVMV', '1.5 HP'],
    ['Máy lạnh HAIER HR-10VSP', '1 HP'],
    ['Máy lạnh HAIER HR-13VSP', '1.5 HP'],
    ['Máy lạnh HAIER HR-10VSA', '1 HP'],
    ['Máy lạnh HAIER HR-13VSA', '1.5 HP'],
    ['Máy lạnh HAIER HR-10VQI', '1 HP'],
    ['Máy lạnh HAIER HR-13VQI', '1.5 HP'],
    ['Máy lạnh HAIER HR-18VQI', '2 HP'],
    ['Máy lạnh Hisense AS-10TR4RLRCA00', '1 HP'],
    ['Máy lạnh Hisense AS-12TR4RLRCA00', '1.5 HP'],
    ['Máy lạnh Hisense AS-18TR4RMSCA01', '2 HP'],
    ['Máy lạnh Hisense AS-10TR4RGUUA00', '1 HP'],
    ['Máy lạnh Hisense AS-12TR4RGUUA00', '1.5 HP'],
    ['Máy lạnh Hisense AS-12TW4RWUVA00', '2 HP'],
    ['Máy lạnh LG IEC09M2', '1 HP'],
    ['Máy lạnh LG IFC09M1', '1 HP'],
    ['Máy lạnh LG IFC12M1', '1.5 HP'],
    ['Máy lạnh LG IFC18M1', '2 HP'],
    ['Máy lạnh LG IFC24M1', '2.5 HP'],
    ['Máy lạnh Nagakawa NIS-C09R2T28', '1 HP'],
    ['Máy lạnh Nagakawa NIS-C12R2T28', '1.5 HP'],
    ['Máy lạnh Nagakawa NIS-C18R2T28', '2 HP'],
    ['Máy lạnh Nagakawa NIS - C24R2T28', '2.5 HP'],
    ['Máy lạnh Nagakawa NIS-C09R2T62', '1 HP'],
    ['Máy lạnh Nagakawa NIS-C12R2T62', '1.5 HP'],
    ['Máy lạnh Nagakawa NIS-C18R2T62', '2 HP'],
    ['Máy lạnh Nagakawa NIS-C24R2T62', '2.5 HP'],
    ['Máy lạnh Panasonic CU/CS-U9BKH-8', '1 HP'],
    ['Máy lạnh Panasonic CU/CS-U12BKH-8', '1.5 HP'],
    ['Máy lạnh Panasonic CU/CS-U18BKH-8', '2 HP'],
    ['Máy lạnh Panasonic CU/CS-U24BKH-8', '2.5 HP'],
    ['Máy lạnh Panasonic CU/CS-PU9AKH-8', '1 HP'],
    ['Máy lạnh Panasonic CU/CS-PU12AKH-8', '1.5 HP'],
    ['Máy lạnh Samsung AR50H10D1BHNSV', '1 HP'],
    ['Máy lạnh Samsung AR50H13D1BHNSV', '1.5 HP'],
    ['Máy lạnh Samsung AR40H09D0ATNSV', '1 HP'],
    ['Máy lạnh Samsung AR40H12D0ATNSV', '1.5 HP'],
    ['Máy lạnh SUNHOUSE SHR-AW09IC650', '1 HP'],
    ['Máy lạnh SUNHOUSE SHR-AW12IC650', '1.5 HP'],
    ['Máy lạnh SUNHOUSE SHR-AW18IC650', '2 HP'],
    ['Máy lạnh SUNHOUSE SHR-AW24IC610', '2.5 HP'],
    ['Máy lạnh Aqua AQA-RV10EA', '1 HP'],
    ['Máy lạnh Aqua AQA-RV13EA', '1.5 HP'],

    // --- TIVI ---
    ['TIVI NANOCELL LG 43NANO80ASA', 'Dưới=43 inch'],
    ['TIVI NANOCELL LG 50NANO80ASA', '49 inch - 55 inch'],
    ['TIVI NANOCELL LG 55NANO80ASA', '49 inch - 55 inch'],
    ['TIVI NANOCELL LG 65NANO80ASA', '58 inch-75 inch'],
    ['TIVI NANOCELL LG 75NANO80ASA', '58 inch-75 inch'],
    ['TIVI QNED LG 85QNED70BSA', 'Lớn hơn 75 inch'],
    ['TIVI QNED LG 75QNED70BSA', '58 inch-75 inch'],
    ['TIVI QNED LG 65QNED70BSA', '58 inch-75 inch'],
    ['TIVI QNED LG 55QNED70BSA', '49 inch - 55 inch'],
    ['TIVI QNED LG 50QNED70BSA', '49 inch - 55 inch'],
    ['TIVI QNED LG 43QNED70BSA', 'Dưới=43 inch'],
    ['Tivi OLED Samsung QA65S85HA', '58 inch-75 inch'],
    ['Tivi OLED Samsung QA55S85HA', '49 inch - 55 inch'],
    ['Tivi OLED Samsung QA55S85FAEXXV', '49 inch - 55 inch'],
    ['Tivi OLED Samsung QA65S85FAEXXV', '58 inch-75 inch'],
    ['Tivi OLED Samsung QA77S85FAEXXV', '58 inch-75 inch'],
    ['Tivi Mini LED Samsung UA65M8XHA', '58 inch-75 inch'],
    ['Tivi Mini LED Samsung UA55M8XHA', '49 inch - 55 inch'],
    ['Tivi LED Samsung UA70U8500HKXXV', '58 inch-75 inch'],
    ['Tivi LED FHD Aqua AQT43K800FG', 'Dưới=43 inch'],
    ['Tivi QLED Aqua AQT55S800UX', '49 inch - 55 inch'],
    ['Tivi QLED Aqua AQT65S800UX', '58 inch-75 inch'],
    ['Tivi QLED Aqua AQT55S80EUX', '49 inch - 55 inch'],
    ['Google Tivi UHD Aqua AQT55K85FUX', '49 inch - 55 inch'],
    ['Tivi QLED Aqua AQT65S80EUX', '58 inch-75 inch'],
    ['Tivi Qled Haier H55S85GUX', '49 inch - 55 inch'],
    ['Tivi QD-MiniLED Haier H100M96GUX', 'Lớn hơn 75 inch'],
    ['Tivi MiniLED Haier H75M92GUX', '58 inch-75 inch'],
    ['Tivi MiniLED Haier H65M92GUX', '58 inch-75 inch'],
    ['Tivi Qled Haier H75S85GUX', '58 inch-75 inch'],
    ['Tivi Qled Haier H65S85GUX', '58 inch-75 inch'],
    ['Tivi QLED HD Hisense 32Q5S', 'Dưới=43 inch'],
    ['Tivi LED FHD Hisense 43A5S', 'Dưới=43 inch'],
    ['Tivi LED 4K Hisense 58A6Q', '58 inch-75 inch'],
    ['Tivi QLED FHD Hisense 40Q5S', 'Dưới=43 inch'],
    ['Tivi LED Hisense 65A6Q', '58 inch-75 inch'],
    ['Tivi LED Sony K-55S25 (BRAVIA 2 II)', '49 inch - 55 inch'],
    ['Tivi LED Sony K-65S25 (BRAVIA 2 II)', '58 inch-75 inch'],
    ['Tivi LED Sony K-55XR33VM2 (BRAVIA 3 II)', '49 inch - 55 inch'],
    ['Tivi LED Sony K-50S25 (BRAVIA 2 II)', '49 inch - 55 inch'],
    ['Tivi LED Sony K-65XR33VM2 (BRAVIA 3 II)', '58 inch-75 inch'],
    ['Tivi LED Sony K-75S25 (BRAVIA 2 II)', '58 inch-75 inch'],
    ['Tivi LED Sony K-75XR33VM2 (BRAVIA 3 II)', '58 inch-75 inch'],
    ['TCL 4K Google TV 43P6K', 'Dưới=43 inch'],
    ['TCL QLED TV 55P7L', '49 inch - 55 inch'],
    ['TCL QLED TV 65P7L', '58 inch-75 inch'],
    ['TCL QLED TV 50P7K', '49 inch - 55 inch'],
    ['TCL 4K Google TV 75P6K', '58 inch-75 inch'],
    ['TCL 4K Google TV 65P6K', '58 inch-75 inch'],
    ['TCL 4K Google TV 75P69K', '58 inch-75 inch'],
    ['TCL 4K Google TV 65P69K', '58 inch-75 inch'],
    ['Tivi LED 4K Toshiba 43C350RP', 'Dưới=43 inch'],
    ['Tivi LED 4K Toshiba 55C350RP', '49 inch - 55 inch'],
    ['Tivi QLED FHD Toshiba 40V37SP', 'Dưới=43 inch'],
    ['Tivi LED 4K Toshiba 65C350RP', '58 inch-75 inch']
  ];

  function detectCategory(name) {
    const norm = removeTones(name);
    if (norm.includes('tu lanh')) return 'Tủ lạnh';
    if (norm.includes('may giat')) return 'Máy giặt';
    if (norm.includes('may lanh')) return 'Máy lạnh';
    if (norm.includes('tivi') || norm.includes(' tv ') || norm.endsWith(' tv') || norm.startsWith('tcl ')) return 'Tivi';
    return 'Khác';
  }

  function removeTones(str) {
    return String(str == null ? '' : str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildDefaultProducts() {
    return RAW_DEFAULT_PRODUCTS.map((row, idx) => ({
      id: 'sp_' + (idx + 1),
      name: String(row[0] || '').trim(),
      spec: String(row[1] || '').trim(),
      category: detectCategory(row[0])
    }));
  }

  function createDefaultSelectionMap(products) {
    // Mặc định chọn sẵn 6 sản phẩm đầu (= 1 trang A4 mẫu đầy đủ 6 sticker để xem trước ngay)
    const map = {};
    products.slice(0, SP_PER_PAGE).forEach((p) => {
      map[p.id] = 1;
    });
    return map;
  }

  const DEFAULT_CONFIG = {
    topHeadline: 'NGÀY SALE SẬP SÀN',
    boxTitle: 'SP ĐẶC QUYỀN',
    uppercaseName: true,
    showCutGuides: true,
    viewMode: 'a4', // 'a4' | 'single'
    currentPage: 1,
    activeCategory: 'ALL',
    searchQuery: ''
  };

  let spProducts = buildDefaultProducts();
  let spSelectedMap = createDefaultSelectionMap(spProducts); // { [id]: qty }
  let spConfig = Object.assign({}, DEFAULT_CONFIG);
  let isExportingPdf = false;
  let resizeTimer = null;

  // --------------------------------------------------------------------------
  // 1. PERSISTENCE (localStorage)
  // --------------------------------------------------------------------------

  function loadSpecialState() {
    try {
      const raw = localStorage.getItem(SP_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      if (parsed.config && typeof parsed.config === 'object') {
        spConfig = Object.assign({}, DEFAULT_CONFIG, parsed.config);
      }
      if (Array.isArray(parsed.customProducts) && parsed.customProducts.length > 0) {
        const defaults = buildDefaultProducts();
        spProducts = defaults.concat(parsed.customProducts);
      }
      if (parsed.selectedMap && typeof parsed.selectedMap === 'object') {
        const validIds = new Set(spProducts.map((p) => p.id));
        const cleanSel = {};
        Object.keys(parsed.selectedMap).forEach((id) => {
          const q = parseInt(parsed.selectedMap[id], 10);
          if (validIds.has(id) && !isNaN(q) && q >= 1) {
            cleanSel[id] = Math.min(60, q);
          }
        });
        spSelectedMap = cleanSel;
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  function saveSpecialState() {
    try {
      const customProducts = spProducts.filter((p) => String(p.id).startsWith('sp_custom_'));
      localStorage.setItem(
        SP_STORAGE_KEY,
        JSON.stringify({
          config: spConfig,
          selectedMap: spSelectedMap,
          customProducts: customProducts
        })
      );
    } catch (e) {
      // Ignore quota errors
    }
  }

  // --------------------------------------------------------------------------
  // 2. PRINT QUEUE EXPANSION & PAGINATION
  // --------------------------------------------------------------------------

  function getPrintQueue() {
    const queue = [];
    spProducts.forEach((prod) => {
      const qty = parseInt(spSelectedMap[prod.id], 10) || 0;
      for (let i = 0; i < qty; i++) {
        queue.push(prod);
      }
    });
    return queue;
  }

  function getSelectedProductCount() {
    let cnt = 0;
    spProducts.forEach((p) => {
      if ((parseInt(spSelectedMap[p.id], 10) || 0) > 0) cnt += 1;
    });
    return cnt;
  }

  function getTotalStickers() {
    return getPrintQueue().length;
  }

  function getTotalPages(totalStickers) {
    const count = typeof totalStickers === 'number' ? totalStickers : getTotalStickers();
    return Math.max(1, Math.ceil(count / SP_PER_PAGE));
  }

  function getFilteredProducts() {
    const cat = spConfig.activeCategory || 'ALL';
    const q = removeTones(String(spConfig.searchQuery || '').trim());
    return spProducts.filter((p) => {
      if (cat === 'SELECTED') {
        if (!((parseInt(spSelectedMap[p.id], 10) || 0) > 0)) return false;
      } else if (cat !== 'ALL' && p.category !== cat) {
        return false;
      }
      if (!q) return true;
      return (
        removeTones(p.name).includes(q) ||
        removeTones(p.spec).includes(q) ||
        removeTones(p.category).includes(q)
      );
    });
  }

  // --------------------------------------------------------------------------
  // 3. STICKER TEMPLATE — EXACT B&W REPLICA OF REFERENCE IMAGE #2
  //    Displays ONLY the product name in the bottom area (no specs/prices).
  // --------------------------------------------------------------------------

  function buildStickmanIconSvg(isInverted) {
    const circleFill = isInverted ? '#ffffff' : '#000000';
    const figStroke = isInverted ? '#000000' : '#ffffff';
    return `<svg class="sp-stk-logo-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="${circleFill}"></circle>
      <circle cx="13.2" cy="6.6" r="2.1" fill="${figStroke}"></circle>
      <path d="M7.5 11.5 L12.2 10.2 L16.8 11.4 M12.2 10.2 L11.4 14.8 L8.2 18.8 M11.4 14.8 L15.6 18.4"
            fill="none" stroke="${figStroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>
    </svg>`;
  }

  function buildStickerCardHtml(product) {
    const topLine = String(spConfig.topHeadline || '').trim();
    const boxTitle = String(spConfig.boxTitle || '').trim() || 'SP ĐẶC QUYỀN';
    const prodName = String(product && product.name ? product.name : '').trim();
    const upperCls = spConfig.uppercaseName ? ' is-uppercase' : '';

    return `
      <div class="sp-sticker-card">
        ${topLine ? `<div class="sp-stk-top-headline" data-sp-fit-line="top">${escapeHtml(topLine)}</div>` : ''}
        <div class="sp-stk-mid-frame-wrap">
          <div class="sp-stk-logo-strip">
            <span class="sp-stk-logo-tgdd">${buildStickmanIconSvg(true)}<span>thegioididong</span></span>
            <span class="sp-stk-logo-dmx">${buildStickmanIconSvg(false)}<span>Điện máy<strong>XANH</strong></span></span>
          </div>
          <div class="sp-stk-mid-box">
            <div class="sp-stk-box-title" data-sp-fit-line="box">${escapeHtml(boxTitle)}</div>
          </div>
        </div>
        <div class="sp-stk-product-zone">
          <div class="sp-stk-product-name${upperCls}" data-sp-fit-name="1">${escapeHtml(prodName)}</div>
        </div>
      </div>
    `;
  }

  function buildA4PageHtml(pageIndex, queue) {
    const items = Array.isArray(queue) ? queue : getPrintQueue();
    const startIdx = (pageIndex - 1) * SP_PER_PAGE;
    const cutCls = spConfig.showCutGuides ? ' has-cut-guides' : '';
    let slotsHtml = '';

    for (let slot = 0; slot < SP_PER_PAGE; slot++) {
      const prod = items[startIdx + slot];
      if (prod) {
        slotsHtml += `<div class="sp-sticker-slot">${buildStickerCardHtml(prod)}</div>`;
      } else {
        slotsHtml += `<div class="sp-sticker-slot is-empty"></div>`;
      }
    }

    return `<div class="sp-a4-page${cutCls}" data-page="${pageIndex}">${slotsHtml}</div>`;
  }

  // --------------------------------------------------------------------------
  // 4. AUTO-FIT TYPOGRAPHY (SINGLE-LINE HEADERS + MULTI-LINE PRODUCT NAME)
  // --------------------------------------------------------------------------

  function autoFitSingleLine(el, minPx) {
    if (!el || !el.clientWidth) return;
    el.style.fontSize = '';
    const computed = parseFloat(window.getComputedStyle(el).fontSize) || 26;
    let size = computed;
    const maxW = el.clientWidth - 2;
    while (el.scrollWidth > maxW && size > minPx) {
      size -= 1;
      el.style.fontSize = size + 'px';
    }
  }

  function autoFitProductName(el, minPx) {
    if (!el || !el.parentElement) return;
    el.style.fontSize = '';
    const parent = el.parentElement;
    const maxH = parent.clientHeight - 4;
    const maxW = parent.clientWidth - 4;
    if (maxH <= 0 || maxW <= 0) return;

    let size = parseFloat(window.getComputedStyle(el).fontSize) || 26;
    while ((el.scrollHeight > maxH || el.scrollWidth > maxW) && size > minPx) {
      size -= 1;
      el.style.fontSize = size + 'px';
    }
  }

  function autoFitContainer(root) {
    if (!root) return;
    root.querySelectorAll('[data-sp-fit-line="top"]').forEach((el) => autoFitSingleLine(el, 14));
    root.querySelectorAll('[data-sp-fit-line="box"]').forEach((el) => autoFitSingleLine(el, 18));
    root.querySelectorAll('[data-sp-fit-name="1"]').forEach((el) => autoFitProductName(el, 12));
  }

  // --------------------------------------------------------------------------
  // 5. LIVE PREVIEW RENDERING & RESPONSIVE SCALING
  // --------------------------------------------------------------------------

  function applyPreviewScaling() {
    const stage = document.getElementById('spPreviewStage');
    const scaleWrap = document.getElementById('spA4ScaleWrap');
    const pageEl = scaleWrap ? scaleWrap.querySelector('.sp-a4-page') : null;
    if (!stage || !scaleWrap || !pageEl) return;

    const availW = Math.max(260, stage.clientWidth - 36);
    const scale = Math.min(1, availW / SP_A4_W);

    pageEl.style.transformOrigin = 'top center';
    pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
    scaleWrap.style.width = Math.round(SP_A4_W * scale) + 'px';
    scaleWrap.style.height = Math.round(SP_A4_H * scale) + 'px';
  }

  function updateSummaryStats(queue) {
    const items = Array.isArray(queue) ? queue : getPrintQueue();
    const totalStickers = items.length;
    const totalPages = totalStickers > 0 ? Math.ceil(totalStickers / SP_PER_PAGE) : 0;
    const selectedProds = getSelectedProductCount();

    const elTotal = document.getElementById('spStatTotalProducts');
    const elStickers = document.getElementById('spStatStickers');
    const elPages = document.getElementById('spStatPages');

    if (elTotal) elTotal.textContent = `${selectedProds}/${spProducts.length}`;
    if (elStickers) elStickers.textContent = String(totalStickers);
    if (elPages) elPages.textContent = String(totalPages);

    const btnPrint = document.getElementById('spBtnPrintA4');
    const btnPdf = document.getElementById('spBtnExportPdf');
    const empty = totalStickers === 0;
    if (btnPrint) btnPrint.disabled = empty;
    if (btnPdf) btnPdf.disabled = empty || isExportingPdf;

    // Update category pill counts
    const counts = { ALL: spProducts.length, SELECTED: selectedProds };
    spProducts.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    document.querySelectorAll('.sp-cat-pill').forEach((btn) => {
      const cat = btn.dataset.cat;
      const baseLabel = btn.dataset.label || btn.textContent;
      const num = counts[cat] || 0;
      btn.textContent = `${baseLabel} (${num})`;
      btn.classList.toggle('active', cat === spConfig.activeCategory);
    });
  }

  function renderProductChecklist() {
    const listEl = document.getElementById('spProductList');
    if (!listEl) return;

    const filtered = getFilteredProducts();
    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="text-align:center; padding: 20px 10px; font-size: 0.78rem; color: #64748b;">Không tìm thấy sản phẩm phù hợp.</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((p) => {
        const qty = parseInt(spSelectedMap[p.id], 10) || 0;
        const isSel = qty > 0;
        return `
          <div class="sp-product-row${isSel ? ' selected' : ''}" data-sp-id="${escapeHtml(p.id)}">
            <input type="checkbox" class="sp-product-chk" data-sp-chk="${escapeHtml(p.id)}" ${isSel ? 'checked' : ''} aria-label="Chọn ${escapeHtml(p.name)}">
            <div class="sp-product-info" data-sp-toggle="${escapeHtml(p.id)}">
              <div class="sp-product-name">${escapeHtml(p.name)}</div>
              <div class="sp-product-meta">
                <span class="sp-cat-tag">${escapeHtml(p.category)}</span>
                ${p.spec ? `<span>${escapeHtml(p.spec)}</span>` : ''}
              </div>
            </div>
            ${
              isSel
                ? `<div class="sp-qty-box">
                     <button type="button" class="sp-qty-btn" data-sp-dec="${escapeHtml(p.id)}" title="Giảm 1 tem">−</button>
                     <span class="sp-qty-val">${qty}</span>
                     <button type="button" class="sp-qty-btn" data-sp-inc="${escapeHtml(p.id)}" title="Tăng 1 tem">+</button>
                     <button type="button" class="sp-quick-6-btn" data-sp-set6="${escapeHtml(p.id)}" title="In 6 tem (đủ 1 trang A4)">×6</button>
                   </div>`
                : `<button type="button" class="sp-quick-6-btn" data-sp-set6="${escapeHtml(p.id)}" title="Chọn in 6 tem (1 trang A4)">+6 tem</button>`
            }
          </div>
        `;
      })
      .join('');
  }

  function renderSpecialPreview() {
    const stage = document.getElementById('spPreviewStage');
    if (!stage) return;

    const queue = getPrintQueue();
    updateSummaryStats(queue);

    const totalStickers = queue.length;
    const totalPages = getTotalPages(totalStickers);
    if (spConfig.currentPage > totalPages) spConfig.currentPage = totalPages;
    if (spConfig.currentPage < 1) spConfig.currentPage = 1;

    const btnA4 = document.getElementById('spBtnViewA4');
    const btnSingle = document.getElementById('spBtnViewSingle');
    if (btnA4) btnA4.classList.toggle('active', spConfig.viewMode === 'a4');
    if (btnSingle) btnSingle.classList.toggle('active', spConfig.viewMode === 'single');

    const pager = document.getElementById('spPagerControls');
    const jumpInp = document.getElementById('spPageJumpInput');
    const pageInfo = document.getElementById('spPageInfoText');
    const btnPrev = document.getElementById('spBtnPrevPage');
    const btnNext = document.getElementById('spBtnNextPage');

    if (totalStickers === 0) {
      if (pager) pager.style.display = 'none';
      stage.innerHTML = `
        <div class="sp-stage-empty">
          <i class="fa-solid fa-tags"></i>
          <h3>Chưa chọn sản phẩm nào để in sticker</h3>
          <p>Tích chọn các sản phẩm ở danh sách bên trái (hoặc bấm <strong>Chọn tất cả</strong>) để xem trước trang A4 gồm 6 sticker.</p>
        </div>
      `;
      return;
    }

    if (spConfig.viewMode === 'single') {
      if (pager) pager.style.display = 'inline-flex';
      const maxItem = totalStickers;
      if (spConfig.currentPage > maxItem) spConfig.currentPage = maxItem;
      const curItem = queue[spConfig.currentPage - 1];

      if (jumpInp) {
        jumpInp.max = String(maxItem);
        jumpInp.value = String(spConfig.currentPage);
      }
      if (pageInfo) pageInfo.textContent = `/ ${maxItem} tem`;
      if (btnPrev) btnPrev.disabled = spConfig.currentPage <= 1;
      if (btnNext) btnNext.disabled = spConfig.currentPage >= maxItem;

      stage.innerHTML = `
        <div class="sp-single-preview-wrap">
          ${buildStickerCardHtml(curItem)}
          <div class="sp-single-caption">Tem ${spConfig.currentPage}/${maxItem} • Chỉ hiển thị tên sản phẩm theo chuẩn Hình 2</div>
        </div>
      `;
      autoFitContainer(stage);
      return;
    }

    // A4 6-up mode
    if (pager) pager.style.display = 'inline-flex';
    const startNo = (spConfig.currentPage - 1) * SP_PER_PAGE + 1;
    const endNo = Math.min(totalStickers, spConfig.currentPage * SP_PER_PAGE);

    if (jumpInp) {
      jumpInp.max = String(totalPages);
      jumpInp.value = String(spConfig.currentPage);
    }
    if (pageInfo) pageInfo.textContent = `/ ${totalPages} (Tem ${startNo}–${endNo})`;
    if (btnPrev) btnPrev.disabled = spConfig.currentPage <= 1;
    if (btnNext) btnNext.disabled = spConfig.currentPage >= totalPages;

    stage.innerHTML = `<div class="sp-a4-scale-wrap" id="spA4ScaleWrap">${buildA4PageHtml(spConfig.currentPage, queue)}</div>`;
    autoFitContainer(stage);
    applyPreviewScaling();
  }

  // --------------------------------------------------------------------------
  // 6. DIRECT A4 PRINT (ISOLATED IFRAME — 6 STICKERS PER A4 PORTRAIT PAGE)
  // --------------------------------------------------------------------------

  async function printSpecialStickersA4() {
    const queue = getPrintQueue();
    if (queue.length === 0) {
      alert('Vui lòng chọn ít nhất 1 sản phẩm trước khi in!');
      return;
    }

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) {}
    }

    const totalPages = getTotalPages(queue.length);
    let allPagesHtml = '';
    for (let p = 1; p <= totalPages; p++) {
      allPagesHtml += buildA4PageHtml(p, queue);
    }

    const baseHref = window.location.href.replace(/[^/]*$/, '');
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
  <title>In Sticker SP Đặc Quyền A4 (${queue.length} tem — ${totalPages} trang)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800;900&family=Montserrat:wght@800;900&family=Anton&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="lottery.css?v=20261212_v3">
  <link rel="stylesheet" href="special.css?v=20261216_v1">
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .sp-a4-page {
      width: 210mm;
      height: 297mm;
      box-shadow: none !important;
      page-break-after: always;
      break-after: page;
    }
    .sp-a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  </style>
</head>
<body>${allPagesHtml}</body>
</html>`);
    doc.close();

    iframe.onload = async () => {
      try {
        if (doc.fonts && doc.fonts.ready) {
          await doc.fonts.ready;
        }
      } catch (e) {}
      autoFitContainer(doc.body);
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }, 250);
    };
  }

  // --------------------------------------------------------------------------
  // 7. MULTI-PAGE A4 PDF EXPORT (jsPDF + html2canvas)
  // --------------------------------------------------------------------------

  async function exportSpecialStickersPdf() {
    if (isExportingPdf) return;
    const queue = getPrintQueue();
    if (queue.length === 0) {
      alert('Vui lòng chọn ít nhất 1 sản phẩm trước khi xuất PDF!');
      return;
    }
    if (typeof window.html2canvas !== 'function' || !window.jspdf || !window.jspdf.jsPDF) {
      alert('Không tải được thư viện xuất PDF (html2canvas/jsPDF). Bạn có thể dùng nút "In trực tiếp A4" → Lưu thành PDF.');
      return;
    }

    isExportingPdf = true;
    const btnPdf = document.getElementById('spBtnExportPdf');
    const progWrap = document.getElementById('spPdfProgressWrap');
    const progLabel = document.getElementById('spPdfProgressLabel');
    const progPct = document.getElementById('spPdfProgressPct');
    const progFill = document.getElementById('spPdfProgressFill');

    if (btnPdf) btnPdf.disabled = true;
    if (progWrap) progWrap.classList.add('visible');

    let captureHost = document.getElementById('spPdfCaptureHost');
    if (!captureHost) {
      captureHost = document.createElement('div');
      captureHost.id = 'spPdfCaptureHost';
      document.body.appendChild(captureHost);
    }

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const totalPages = getTotalPages(queue.length);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const captureScale = totalPages <= 25 ? 2 : 1.6;

      for (let p = 1; p <= totalPages; p++) {
        const pct = Math.round(((p - 1) / totalPages) * 100);
        if (progLabel) progLabel.textContent = `Đang xuất trang A4 ${p}/${totalPages}...`;
        if (progPct) progPct.textContent = pct + '%';
        if (progFill) progFill.style.width = pct + '%';

        captureHost.innerHTML = buildA4PageHtml(p, queue);
        const pageEl = captureHost.querySelector('.sp-a4-page');
        autoFitContainer(pageEl);

        const canvas = await window.html2canvas(pageEl, {
          scale: captureScale,
          width: SP_A4_W,
          height: SP_A4_H,
          windowWidth: SP_A4_W,
          windowHeight: SP_A4_H,
          backgroundColor: '#ffffff',
          useCORS: true,
          allowTaint: false,
          logging: false
        });

        if (p > 1) {
          pdf.addPage('a4', 'portrait');
        }

        const usePng = totalPages <= 20;
        const imgData = usePng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.94);
        pdf.addImage(imgData, usePng ? 'PNG' : 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

        canvas.width = 0;
        canvas.height = 0;
        await new Promise((r) => setTimeout(r, 12));
      }

      if (progLabel) progLabel.textContent = `Hoàn tất ${totalPages} trang A4 (${queue.length} sticker)!`;
      if (progPct) progPct.textContent = '100%';
      if (progFill) progFill.style.width = '100%';

      const today = new Date().toISOString().slice(0, 10);
      const fileName = `Sticker_SP_Dac_Quyen_A4_${queue.length}tem_${today}.pdf`;
      pdf.save(fileName);

      if (typeof showToast === 'function') {
        showToast(`Đã xuất file ${fileName} (${totalPages} trang A4)`, 'success');
      }
    } catch (err) {
      console.error('Lỗi xuất PDF SP Đặc Quyền:', err);
      alert('Có lỗi khi xuất PDF: ' + (err && err.message ? err.message : err));
    } finally {
      if (captureHost) captureHost.innerHTML = '';
      isExportingPdf = false;
      if (btnPdf) btnPdf.disabled = getTotalStickers() === 0;
      setTimeout(() => {
        if (progWrap) progWrap.classList.remove('visible');
      }, 2200);
    }
  }

  // --------------------------------------------------------------------------
  // 8. ADD / PASTE EXTRA PRODUCTS
  // --------------------------------------------------------------------------

  function handleAddPastedProducts() {
    const ta = document.getElementById('spInputAddProducts');
    if (!ta) return;
    const rawLines = ta.value.split(/\r?\n/);
    let addedCount = 0;

    rawLines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      // Hỗ trợ dán từ Excel (chỉ lấy cột đầu là tên sản phẩm, cột 2 làm quy cách tìm kiếm nếu có)
      const cols = trimmed.includes('\t') ? trimmed.split('\t').map((c) => c.trim()) : [trimmed, ''];
      const name = cols[0];
      const spec = cols[1] || '';
      if (!name) return;

      const existing = spProducts.find((p) => removeTones(p.name) === removeTones(name));
      if (existing) {
        spSelectedMap[existing.id] = (parseInt(spSelectedMap[existing.id], 10) || 0) || 1;
        return;
      }

      const newId = 'sp_custom_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const newProd = {
        id: newId,
        name: name,
        spec: spec,
        category: detectCategory(name)
      };
      spProducts.unshift(newProd);
      spSelectedMap[newId] = 1;
      addedCount += 1;
    });

    if (addedCount === 0 && !ta.value.trim()) {
      alert('Vui lòng nhập hoặc dán ít nhất 1 tên sản phẩm (mỗi sản phẩm 1 dòng).');
      return;
    }

    ta.value = '';
    const drawer = document.getElementById('spAddDrawer');
    if (drawer) drawer.classList.remove('open');

    saveSpecialState();
    renderProductChecklist();
    renderSpecialPreview();

    if (typeof showToast === 'function') {
      showToast(`Đã thêm ${addedCount} sản phẩm mới vào danh sách in sticker!`, 'success');
    }
  }

  // --------------------------------------------------------------------------
  // 9. UI SYNC & EVENT BINDINGS
  // --------------------------------------------------------------------------

  function syncInputsFromConfig() {
    const topInp = document.getElementById('spInputTopHeadline');
    const boxInp = document.getElementById('spInputBoxTitle');
    const chkUpper = document.getElementById('spChkUppercase');
    const chkCut = document.getElementById('spChkCutGuides');
    const searchInp = document.getElementById('spInputSearch');

    if (topInp) topInp.value = spConfig.topHeadline || '';
    if (boxInp) boxInp.value = spConfig.boxTitle || '';
    if (chkUpper) chkUpper.checked = Boolean(spConfig.uppercaseName);
    if (chkCut) chkCut.checked = Boolean(spConfig.showCutGuides);
    if (searchInp) searchInp.value = spConfig.searchQuery || '';
  }

  function bindSpecialEvents() {
    const on = (id, ev, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };

    on('spInputTopHeadline', 'input', (e) => {
      spConfig.topHeadline = e.target.value;
      saveSpecialState();
      renderSpecialPreview();
    });

    on('spInputBoxTitle', 'input', (e) => {
      spConfig.boxTitle = e.target.value;
      saveSpecialState();
      renderSpecialPreview();
    });

    document.querySelectorAll('.sp-top-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        spConfig.topHeadline = btn.dataset.val || '';
        const inp = document.getElementById('spInputTopHeadline');
        if (inp) inp.value = spConfig.topHeadline;
        saveSpecialState();
        renderSpecialPreview();
      });
    });

    document.querySelectorAll('.sp-box-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        spConfig.boxTitle = btn.dataset.val || 'SP ĐẶC QUYỀN';
        const inp = document.getElementById('spInputBoxTitle');
        if (inp) inp.value = spConfig.boxTitle;
        saveSpecialState();
        renderSpecialPreview();
      });
    });

    on('spChkUppercase', 'change', (e) => {
      spConfig.uppercaseName = Boolean(e.target.checked);
      saveSpecialState();
      renderSpecialPreview();
    });

    on('spChkCutGuides', 'change', (e) => {
      spConfig.showCutGuides = Boolean(e.target.checked);
      saveSpecialState();
      renderSpecialPreview();
    });

    // Category filter pills
    document.querySelectorAll('.sp-cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        spConfig.activeCategory = btn.dataset.cat || 'ALL';
        saveSpecialState();
        renderProductChecklist();
        updateSummaryStats();
      });
    });

    // Search input
    on('spInputSearch', 'input', (e) => {
      spConfig.searchQuery = e.target.value;
      renderProductChecklist();
    });

    // Bulk selection buttons
    on('spBtnSelectFiltered', 'click', () => {
      const filtered = getFilteredProducts();
      filtered.forEach((p) => {
        if (!(parseInt(spSelectedMap[p.id], 10) > 0)) {
          spSelectedMap[p.id] = 1;
        }
      });
      spConfig.currentPage = 1;
      saveSpecialState();
      renderProductChecklist();
      renderSpecialPreview();
    });

    on('spBtnSelectAll', 'click', () => {
      spProducts.forEach((p) => {
        if (!(parseInt(spSelectedMap[p.id], 10) > 0)) {
          spSelectedMap[p.id] = 1;
        }
      });
      spConfig.currentPage = 1;
      saveSpecialState();
      renderProductChecklist();
      renderSpecialPreview();
    });

    on('spBtnClearAll', 'click', () => {
      spSelectedMap = {};
      spConfig.currentPage = 1;
      saveSpecialState();
      renderProductChecklist();
      renderSpecialPreview();
    });

    // Toggle Add/Paste products drawer
    on('spBtnToggleAddDrawer', 'click', () => {
      const drawer = document.getElementById('spAddDrawer');
      if (drawer) {
        drawer.classList.toggle('open');
        if (drawer.classList.contains('open')) {
          const ta = document.getElementById('spInputAddProducts');
          if (ta) ta.focus();
        }
      }
    });

    on('spBtnConfirmAddProducts', 'click', handleAddPastedProducts);

    // Delegated clicks inside product checklist
    const listEl = document.getElementById('spProductList');
    if (listEl) {
      listEl.addEventListener('click', (e) => {
        const set6Btn = e.target.closest('[data-sp-set6]');
        if (set6Btn) {
          const id = set6Btn.getAttribute('data-sp-set6');
          spSelectedMap[id] = 6;
          saveSpecialState();
          renderProductChecklist();
          renderSpecialPreview();
          return;
        }

        const incBtn = e.target.closest('[data-sp-inc]');
        if (incBtn) {
          const id = incBtn.getAttribute('data-sp-inc');
          spSelectedMap[id] = Math.min(60, (parseInt(spSelectedMap[id], 10) || 0) + 1);
          saveSpecialState();
          renderProductChecklist();
          renderSpecialPreview();
          return;
        }

        const decBtn = e.target.closest('[data-sp-dec]');
        if (decBtn) {
          const id = decBtn.getAttribute('data-sp-dec');
          const next = (parseInt(spSelectedMap[id], 10) || 1) - 1;
          if (next <= 0) delete spSelectedMap[id];
          else spSelectedMap[id] = next;
          saveSpecialState();
          renderProductChecklist();
          renderSpecialPreview();
          return;
        }

        const toggleInfo = e.target.closest('[data-sp-toggle]');
        if (toggleInfo) {
          const id = toggleInfo.getAttribute('data-sp-toggle');
          if (spSelectedMap[id]) delete spSelectedMap[id];
          else spSelectedMap[id] = 1;
          saveSpecialState();
          renderProductChecklist();
          renderSpecialPreview();
        }
      });

      listEl.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-sp-chk]');
        if (!chk) return;
        const id = chk.getAttribute('data-sp-chk');
        if (chk.checked) spSelectedMap[id] = (parseInt(spSelectedMap[id], 10) || 0) || 1;
        else delete spSelectedMap[id];
        saveSpecialState();
        renderProductChecklist();
        renderSpecialPreview();
      });
    }

    // View mode toggle
    on('spBtnViewA4', 'click', () => {
      spConfig.viewMode = 'a4';
      spConfig.currentPage = 1;
      saveSpecialState();
      renderSpecialPreview();
    });

    on('spBtnViewSingle', 'click', () => {
      spConfig.viewMode = 'single';
      spConfig.currentPage = 1;
      saveSpecialState();
      renderSpecialPreview();
    });

    // Pagination
    on('spBtnPrevPage', 'click', () => {
      if (spConfig.currentPage > 1) {
        spConfig.currentPage -= 1;
        renderSpecialPreview();
      }
    });

    on('spBtnNextPage', 'click', () => {
      const maxP = spConfig.viewMode === 'single' ? getTotalStickers() : getTotalPages();
      if (spConfig.currentPage < maxP) {
        spConfig.currentPage += 1;
        renderSpecialPreview();
      }
    });

    on('spPageJumpInput', 'change', (e) => {
      const p = parseInt(e.target.value, 10);
      const maxP = Math.max(1, spConfig.viewMode === 'single' ? getTotalStickers() : getTotalPages());
      spConfig.currentPage = isNaN(p) ? 1 : Math.min(maxP, Math.max(1, p));
      renderSpecialPreview();
    });

    // Print, PDF, Reset
    on('spBtnPrintA4', 'click', printSpecialStickersA4);
    on('spBtnExportPdf', 'click', exportSpecialStickersPdf);
    on('spBtnResetDefault', 'click', () => {
      spConfig = Object.assign({}, DEFAULT_CONFIG);
      spProducts = buildDefaultProducts();
      spSelectedMap = createDefaultSelectionMap(spProducts);
      syncInputsFromConfig();
      saveSpecialState();
      renderProductChecklist();
      renderSpecialPreview();
    });

    window.addEventListener('resize', () => {
      const sec = document.getElementById('sectionSpecial');
      if (!sec || sec.style.display === 'none') return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyPreviewScaling, 60);
    });
  }

  function initSpecialModule() {
    if (!document.getElementById('sectionSpecial')) return;
    loadSpecialState();
    syncInputsFromConfig();
    bindSpecialEvents();
    renderProductChecklist();
    renderSpecialPreview();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        const sec = document.getElementById('sectionSpecial');
        if (sec && sec.style.display !== 'none') {
          renderSpecialPreview();
        }
      });
    }
  }

  window.renderSpecialTab = function () {
    renderProductChecklist();
    renderSpecialPreview();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        renderSpecialPreview();
      });
    }
  };

  // Expose read-only test hooks for automated verification
  window.__SPECIAL_MODULE__ = {
    getProducts: () => spProducts,
    getPrintQueue,
    buildStickerCardHtml,
    buildA4PageHtml,
    SP_PER_PAGE
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSpecialModule);
  } else {
    initSpecialModule();
  }
})();
