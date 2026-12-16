/* Creates a single-sheet XLSX from the same rows used by widget CSV export. */
(function () {
  'use strict';

  const encoder = new TextEncoder();
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const sheetNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relationshipNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageNS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  function escapeText(value) {
    return String(value ?? '').replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function sheet(rows) {
    return xml+'<worksheet xmlns="'+sheetNS+'"><sheetData>'+rows.map((row,index) =>
      '<row r="'+(index+1)+'">'+row.map(value => typeof value==='number'&&Number.isFinite(value)
        ? '<c><v>'+value+'</v></c>'
        : '<c t="inlineStr"><is><t xml:space="preserve">'+escapeText(value)+'</t></is></c>').join('')+'</row>'
    ).join('')+'</sheetData></worksheet>';
  }

  const crcTable = Uint32Array.from({length:256},(_,index) => {
    let checksum = index;
    for(let bit=0;bit<8;bit++) checksum=(checksum>>>1)^((checksum&1)?0xedb88320:0);
    return checksum;
  });

  function crc32(bytes) {
    let checksum=0xffffffff;
    for(const byte of bytes) checksum=(checksum>>>8)^crcTable[(checksum^byte)&255];
    return (checksum^0xffffffff)>>>0;
  }

  function zip(files) {
    const body=[],directory=[];
    let offset=0,directorySize=0;
    for(const [path,content] of Object.entries(files)){
      const name=encoder.encode(path),bytes=encoder.encode(content),checksum=crc32(bytes);
      const local=new DataView(new ArrayBuffer(30));
      local.setUint32(0,0x04034b50,true);
      local.setUint16(4,20,true);
      local.setUint16(12,33,true); // DOS date, 1980-01-01
      local.setUint32(14,checksum,true);
      local.setUint32(18,bytes.length,true);
      local.setUint32(22,bytes.length,true);
      local.setUint16(26,name.length,true);

      const central=new DataView(new ArrayBuffer(46));
      central.setUint32(0,0x02014b50,true);
      central.setUint16(4,20,true);
      central.setUint16(6,20,true);
      central.setUint16(14,33,true);
      central.setUint32(16,checksum,true);
      central.setUint32(20,bytes.length,true);
      central.setUint32(24,bytes.length,true);
      central.setUint16(28,name.length,true);
      central.setUint32(42,offset,true);

      body.push(local.buffer,name,bytes);
      directory.push(central.buffer,name);
      offset+=local.byteLength+name.length+bytes.length;
      directorySize+=central.byteLength+name.length;
    }

    const end=new DataView(new ArrayBuffer(22)),size=directory.length/2;
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,size,true);
    end.setUint16(10,size,true);
    end.setUint32(12,directorySize,true);
    end.setUint32(16,offset,true);
    return new Blob([...body,...directory,end.buffer],{type:mime});
  }

  function file(rows) {
    return zip({
      '[Content_Types].xml':xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
        '<Default Extension="xml" ContentType="application/xml"/>'+
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels':xml+'<Relationships xmlns="'+packageNS+'"><Relationship Id="rId1" Type="'+relationshipNS+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml':xml+'<workbook xmlns="'+sheetNS+'" xmlns:r="'+relationshipNS+'"><sheets><sheet name="Export" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':xml+'<Relationships xmlns="'+packageNS+'"><Relationship Id="rId1" Type="'+relationshipNS+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':sheet(rows)
    });
  }

  window.WidgetXlsx={file,mime};
})();
