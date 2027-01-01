// Bundled QRCode for JavaScript, Kazuhiko Arase (MIT). See mksNative-QRCode-LICENSE.txt and mksNative-qrcode-terminal-LICENSE.txt.
import { MKS_MANROPE_DATA } from './mksManrope.mjs';
import {calculatePrintLayout,PAGE_GUARD_MM} from './mksPrintLayout.mjs';
const QR_FACTORIES = {
"QR8bitByte": function(require,module,exports){
var QRMode = require('./QRMode');

function QR8bitByte(data) {
	this.mode = QRMode.MODE_8BIT_BYTE;
	this.data = data;
}

QR8bitByte.prototype = {

	getLength : function() {
		return this.data.length;
	},
	
	write : function(buffer) {
		for (var i = 0; i < this.data.length; i++) {
			// not JIS ...
			buffer.put(this.data.charCodeAt(i), 8);
		}
	}
};

module.exports = QR8bitByte;

},
"QRBitBuffer": function(require,module,exports){
function QRBitBuffer() {
	this.buffer = [];
	this.length = 0;
}

QRBitBuffer.prototype = {

	get : function(index) {
		var bufIndex = Math.floor(index / 8);
		return ( (this.buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
	},
	
	put : function(num, length) {
		for (var i = 0; i < length; i++) {
			this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
		}
	},
	
	getLengthInBits : function() {
		return this.length;
	},
	
	putBit : function(bit) {
	
		var bufIndex = Math.floor(this.length / 8);
		if (this.buffer.length <= bufIndex) {
			this.buffer.push(0);
		}
	
		if (bit) {
			this.buffer[bufIndex] |= (0x80 >>> (this.length % 8) );
		}
	
		this.length++;
	}
};

module.exports = QRBitBuffer;

},
"QRErrorCorrectLevel": function(require,module,exports){
module.exports = {
	L : 1,
	M : 0,
	Q : 3,
	H : 2
};


},
"QRMaskPattern": function(require,module,exports){
module.exports = {
	PATTERN000 : 0,
	PATTERN001 : 1,
	PATTERN010 : 2,
	PATTERN011 : 3,
	PATTERN100 : 4,
	PATTERN101 : 5,
	PATTERN110 : 6,
	PATTERN111 : 7
};

},
"QRMath": function(require,module,exports){
var QRMath = {

	glog : function(n) {
	
		if (n < 1) {
			throw new Error("glog(" + n + ")");
		}
		
		return QRMath.LOG_TABLE[n];
	},
	
	gexp : function(n) {
	
		while (n < 0) {
			n += 255;
		}
	
		while (n >= 256) {
			n -= 255;
		}
	
		return QRMath.EXP_TABLE[n];
	},
	
	EXP_TABLE : new Array(256),
	
	LOG_TABLE : new Array(256)

};
	
for (var i = 0; i < 8; i++) {
	QRMath.EXP_TABLE[i] = 1 << i;
}
for (var i = 8; i < 256; i++) {
	QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
		^ QRMath.EXP_TABLE[i - 5]
		^ QRMath.EXP_TABLE[i - 6]
		^ QRMath.EXP_TABLE[i - 8];
}
for (var i = 0; i < 255; i++) {
	QRMath.LOG_TABLE[QRMath.EXP_TABLE[i] ] = i;
}

module.exports = QRMath;

},
"QRMode": function(require,module,exports){
module.exports = {
    MODE_NUMBER :       1 << 0,
    MODE_ALPHA_NUM :    1 << 1,
    MODE_8BIT_BYTE :    1 << 2,
    MODE_KANJI :        1 << 3
};

},
"QRPolynomial": function(require,module,exports){
var QRMath = require('./QRMath');

function QRPolynomial(num, shift) {
	if (num.length === undefined) {
		throw new Error(num.length + "/" + shift);
	}

	var offset = 0;

	while (offset < num.length && num[offset] === 0) {
		offset++;
	}

	this.num = new Array(num.length - offset + shift);
	for (var i = 0; i < num.length - offset; i++) {
		this.num[i] = num[i + offset];
	}
}

QRPolynomial.prototype = {

	get : function(index) {
		return this.num[index];
	},
	
	getLength : function() {
		return this.num.length;
	},
	
	multiply : function(e) {
	
		var num = new Array(this.getLength() + e.getLength() - 1);
	
		for (var i = 0; i < this.getLength(); i++) {
			for (var j = 0; j < e.getLength(); j++) {
				num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i) ) + QRMath.glog(e.get(j) ) );
			}
		}
	
		return new QRPolynomial(num, 0);
	},
	
	mod : function(e) {
	
		if (this.getLength() - e.getLength() < 0) {
			return this;
		}
	
		var ratio = QRMath.glog(this.get(0) ) - QRMath.glog(e.get(0) );
	
		var num = new Array(this.getLength() );
		
		for (var i = 0; i < this.getLength(); i++) {
			num[i] = this.get(i);
		}
		
		for (var x = 0; x < e.getLength(); x++) {
			num[x] ^= QRMath.gexp(QRMath.glog(e.get(x) ) + ratio);
		}
	
		// recursive call
		return new QRPolynomial(num, 0).mod(e);
	}
};

module.exports = QRPolynomial;

},
"QRRSBlock": function(require,module,exports){
var QRErrorCorrectLevel = require('./QRErrorCorrectLevel');

function QRRSBlock(totalCount, dataCount) {
	this.totalCount = totalCount;
	this.dataCount  = dataCount;
}

QRRSBlock.RS_BLOCK_TABLE = [

	// L
	// M
	// Q
	// H

	// 1
	[1, 26, 19],
	[1, 26, 16],
	[1, 26, 13],
	[1, 26, 9],
	
	// 2
	[1, 44, 34],
	[1, 44, 28],
	[1, 44, 22],
	[1, 44, 16],

	// 3
	[1, 70, 55],
	[1, 70, 44],
	[2, 35, 17],
	[2, 35, 13],

	// 4		
	[1, 100, 80],
	[2, 50, 32],
	[2, 50, 24],
	[4, 25, 9],
	
	// 5
	[1, 134, 108],
	[2, 67, 43],
	[2, 33, 15, 2, 34, 16],
	[2, 33, 11, 2, 34, 12],
	
	// 6
	[2, 86, 68],
	[4, 43, 27],
	[4, 43, 19],
	[4, 43, 15],
	
	// 7		
	[2, 98, 78],
	[4, 49, 31],
	[2, 32, 14, 4, 33, 15],
	[4, 39, 13, 1, 40, 14],
	
	// 8
	[2, 121, 97],
	[2, 60, 38, 2, 61, 39],
	[4, 40, 18, 2, 41, 19],
	[4, 40, 14, 2, 41, 15],
	
	// 9
	[2, 146, 116],
	[3, 58, 36, 2, 59, 37],
	[4, 36, 16, 4, 37, 17],
	[4, 36, 12, 4, 37, 13],
	
	// 10		
	[2, 86, 68, 2, 87, 69],
	[4, 69, 43, 1, 70, 44],
	[6, 43, 19, 2, 44, 20],
	[6, 43, 15, 2, 44, 16],

	// 11
	[4, 101, 81],
	[1, 80, 50, 4, 81, 51],
	[4, 50, 22, 4, 51, 23],
	[3, 36, 12, 8, 37, 13],

	// 12
	[2, 116, 92, 2, 117, 93],
	[6, 58, 36, 2, 59, 37],
	[4, 46, 20, 6, 47, 21],
	[7, 42, 14, 4, 43, 15],

	// 13
	[4, 133, 107],
	[8, 59, 37, 1, 60, 38],
	[8, 44, 20, 4, 45, 21],
	[12, 33, 11, 4, 34, 12],

	// 14
	[3, 145, 115, 1, 146, 116],
	[4, 64, 40, 5, 65, 41],
	[11, 36, 16, 5, 37, 17],
	[11, 36, 12, 5, 37, 13],

	// 15
	[5, 109, 87, 1, 110, 88],
	[5, 65, 41, 5, 66, 42],
	[5, 54, 24, 7, 55, 25],
	[11, 36, 12],

	// 16
	[5, 122, 98, 1, 123, 99],
	[7, 73, 45, 3, 74, 46],
	[15, 43, 19, 2, 44, 20],
	[3, 45, 15, 13, 46, 16],

	// 17
	[1, 135, 107, 5, 136, 108],
	[10, 74, 46, 1, 75, 47],
	[1, 50, 22, 15, 51, 23],
	[2, 42, 14, 17, 43, 15],

	// 18
	[5, 150, 120, 1, 151, 121],
	[9, 69, 43, 4, 70, 44],
	[17, 50, 22, 1, 51, 23],
	[2, 42, 14, 19, 43, 15],

	// 19
	[3, 141, 113, 4, 142, 114],
	[3, 70, 44, 11, 71, 45],
	[17, 47, 21, 4, 48, 22],
	[9, 39, 13, 16, 40, 14],

	// 20
	[3, 135, 107, 5, 136, 108],
	[3, 67, 41, 13, 68, 42],
	[15, 54, 24, 5, 55, 25],
	[15, 43, 15, 10, 44, 16],

	// 21
	[4, 144, 116, 4, 145, 117],
	[17, 68, 42],
	[17, 50, 22, 6, 51, 23],
	[19, 46, 16, 6, 47, 17],

	// 22
	[2, 139, 111, 7, 140, 112],
	[17, 74, 46],
	[7, 54, 24, 16, 55, 25],
	[34, 37, 13],

	// 23
	[4, 151, 121, 5, 152, 122],
	[4, 75, 47, 14, 76, 48],
	[11, 54, 24, 14, 55, 25],
	[16, 45, 15, 14, 46, 16],

	// 24
	[6, 147, 117, 4, 148, 118],
	[6, 73, 45, 14, 74, 46],
	[11, 54, 24, 16, 55, 25],
	[30, 46, 16, 2, 47, 17],

	// 25
	[8, 132, 106, 4, 133, 107],
	[8, 75, 47, 13, 76, 48],
	[7, 54, 24, 22, 55, 25],
	[22, 45, 15, 13, 46, 16],

	// 26
	[10, 142, 114, 2, 143, 115],
	[19, 74, 46, 4, 75, 47],
	[28, 50, 22, 6, 51, 23],
	[33, 46, 16, 4, 47, 17],

	// 27
	[8, 152, 122, 4, 153, 123],
	[22, 73, 45, 3, 74, 46],
	[8, 53, 23, 26, 54, 24],
	[12, 45, 15, 28, 46, 16],

	// 28
	[3, 147, 117, 10, 148, 118],
	[3, 73, 45, 23, 74, 46],
	[4, 54, 24, 31, 55, 25],
	[11, 45, 15, 31, 46, 16],

	// 29
	[7, 146, 116, 7, 147, 117],
	[21, 73, 45, 7, 74, 46],
	[1, 53, 23, 37, 54, 24],
	[19, 45, 15, 26, 46, 16],

	// 30
	[5, 145, 115, 10, 146, 116],
	[19, 75, 47, 10, 76, 48],
	[15, 54, 24, 25, 55, 25],
	[23, 45, 15, 25, 46, 16],

	// 31
	[13, 145, 115, 3, 146, 116],
	[2, 74, 46, 29, 75, 47],
	[42, 54, 24, 1, 55, 25],
	[23, 45, 15, 28, 46, 16],

	// 32
	[17, 145, 115],
	[10, 74, 46, 23, 75, 47],
	[10, 54, 24, 35, 55, 25],
	[19, 45, 15, 35, 46, 16],

	// 33
	[17, 145, 115, 1, 146, 116],
	[14, 74, 46, 21, 75, 47],
	[29, 54, 24, 19, 55, 25],
	[11, 45, 15, 46, 46, 16],

	// 34
	[13, 145, 115, 6, 146, 116],
	[14, 74, 46, 23, 75, 47],
	[44, 54, 24, 7, 55, 25],
	[59, 46, 16, 1, 47, 17],

	// 35
	[12, 151, 121, 7, 152, 122],
	[12, 75, 47, 26, 76, 48],
	[39, 54, 24, 14, 55, 25],
	[22, 45, 15, 41, 46, 16],

	// 36
	[6, 151, 121, 14, 152, 122],
	[6, 75, 47, 34, 76, 48],
	[46, 54, 24, 10, 55, 25],
	[2, 45, 15, 64, 46, 16],

	// 37
	[17, 152, 122, 4, 153, 123],
	[29, 74, 46, 14, 75, 47],
	[49, 54, 24, 10, 55, 25],
	[24, 45, 15, 46, 46, 16],

	// 38
	[4, 152, 122, 18, 153, 123],
	[13, 74, 46, 32, 75, 47],
	[48, 54, 24, 14, 55, 25],
	[42, 45, 15, 32, 46, 16],

	// 39
	[20, 147, 117, 4, 148, 118],
	[40, 75, 47, 7, 76, 48],
	[43, 54, 24, 22, 55, 25],
	[10, 45, 15, 67, 46, 16],

	// 40
	[19, 148, 118, 6, 149, 119],
	[18, 75, 47, 31, 76, 48],
	[34, 54, 24, 34, 55, 25],
	[20, 45, 15, 61, 46, 16]
];

QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
	
	var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
	
	if (rsBlock === undefined) {
		throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
	}

	var length = rsBlock.length / 3;
	
	var list = [];
	
	for (var i = 0; i < length; i++) {

		var count = rsBlock[i * 3 + 0];
		var totalCount = rsBlock[i * 3 + 1];
		var dataCount  = rsBlock[i * 3 + 2];

		for (var j = 0; j < count; j++) {
			list.push(new QRRSBlock(totalCount, dataCount) );	
		}
	}
	
	return list;
};

QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {

	switch(errorCorrectLevel) {
	case QRErrorCorrectLevel.L :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
	case QRErrorCorrectLevel.M :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
	case QRErrorCorrectLevel.Q :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
	case QRErrorCorrectLevel.H :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
	default :
		return undefined;
	}
};

module.exports = QRRSBlock;

},
"QRUtil": function(require,module,exports){
var QRMode = require('./QRMode');
var QRPolynomial = require('./QRPolynomial');
var QRMath = require('./QRMath');
var QRMaskPattern = require('./QRMaskPattern');

var QRUtil = {

    PATTERN_POSITION_TABLE : [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],        
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170]
    ],

    G15 : (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
    G18 : (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
    G15_MASK : (1 << 14) | (1 << 12) | (1 << 10)    | (1 << 4) | (1 << 1),

    getBCHTypeInfo : function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
            d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) ) );    
        }
        return ( (data << 10) | d) ^ QRUtil.G15_MASK;
    },

    getBCHTypeNumber : function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
            d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) ) );    
        }
        return (data << 12) | d;
    },

    getBCHDigit : function(data) {

        var digit = 0;

        while (data !== 0) {
            digit++;
            data >>>= 1;
        }

        return digit;
    },

    getPatternPosition : function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },

    getMask : function(maskPattern, i, j) {
        
        switch (maskPattern) {
            
        case QRMaskPattern.PATTERN000 : return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001 : return i % 2 === 0;
        case QRMaskPattern.PATTERN010 : return j % 3 === 0;
        case QRMaskPattern.PATTERN011 : return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100 : return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 === 0;
        case QRMaskPattern.PATTERN101 : return (i * j) % 2 + (i * j) % 3 === 0;
        case QRMaskPattern.PATTERN110 : return ( (i * j) % 2 + (i * j) % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111 : return ( (i * j) % 3 + (i + j) % 2) % 2 === 0;

        default :
            throw new Error("bad maskPattern:" + maskPattern);
        }
    },

    getErrorCorrectPolynomial : function(errorCorrectLength) {

        var a = new QRPolynomial([1], 0);

        for (var i = 0; i < errorCorrectLength; i++) {
            a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0) );
        }

        return a;
    },

    getLengthInBits : function(mode, type) {

        if (1 <= type && type < 10) {

            // 1 - 9

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 10;
            case QRMode.MODE_ALPHA_NUM  : return 9;
            case QRMode.MODE_8BIT_BYTE  : return 8;
            case QRMode.MODE_KANJI      : return 8;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 27) {

            // 10 - 26

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 12;
            case QRMode.MODE_ALPHA_NUM  : return 11;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 10;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 41) {

            // 27 - 40

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 14;
            case QRMode.MODE_ALPHA_NUM  : return 13;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 12;
            default :
                throw new Error("mode:" + mode);
            }

        } else {
            throw new Error("type:" + type);
        }
    },

    getLostPoint : function(qrCode) {
        
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0; 
        var col = 0;

        
        // LEVEL1
        
        for (row = 0; row < moduleCount; row++) {

            for (col = 0; col < moduleCount; col++) {

                var sameCount = 0;
                var dark = qrCode.isDark(row, col);

                for (var r = -1; r <= 1; r++) {

                    if (row + r < 0 || moduleCount <= row + r) {
                        continue;
                    }

                    for (var c = -1; c <= 1; c++) {

                        if (col + c < 0 || moduleCount <= col + c) {
                            continue;
                        }

                        if (r === 0 && c === 0) {
                            continue;
                        }

                        if (dark === qrCode.isDark(row + r, col + c) ) {
                            sameCount++;
                        }
                    }
                }

                if (sameCount > 5) {
                    lostPoint += (3 + sameCount - 5);
                }
            }
        }

        // LEVEL2

        for (row = 0; row < moduleCount - 1; row++) {
            for (col = 0; col < moduleCount - 1; col++) {
                var count = 0;
                if (qrCode.isDark(row,     col    ) ) count++;
                if (qrCode.isDark(row + 1, col    ) ) count++;
                if (qrCode.isDark(row,     col + 1) ) count++;
                if (qrCode.isDark(row + 1, col + 1) ) count++;
                if (count === 0 || count === 4) {
                    lostPoint += 3;
                }
            }
        }

        // LEVEL3

        for (row = 0; row < moduleCount; row++) {
            for (col = 0; col < moduleCount - 6; col++) {
                if (qrCode.isDark(row, col) && 
                        !qrCode.isDark(row, col + 1) && 
                         qrCode.isDark(row, col + 2) && 
                         qrCode.isDark(row, col + 3) && 
                         qrCode.isDark(row, col + 4) && 
                        !qrCode.isDark(row, col + 5) && 
                         qrCode.isDark(row, col + 6) ) {
                    lostPoint += 40;
                }
            }
        }

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount - 6; row++) {
                if (qrCode.isDark(row, col) &&
                        !qrCode.isDark(row + 1, col) &&
                         qrCode.isDark(row + 2, col) &&
                         qrCode.isDark(row + 3, col) &&
                         qrCode.isDark(row + 4, col) &&
                        !qrCode.isDark(row + 5, col) &&
                         qrCode.isDark(row + 6, col) ) {
                    lostPoint += 40;
                }
            }
        }

        // LEVEL4
        
        var darkCount = 0;

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount; row++) {
                if (qrCode.isDark(row, col) ) {
                    darkCount++;
                }
            }
        }
        
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;

        return lostPoint;       
    }

};

module.exports = QRUtil;

},
"index": function(require,module,exports){
//---------------------------------------------------------------------
// QRCode for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//   http://www.opensource.org/licenses/mit-license.php
//
// The word "QR Code" is registered trademark of 
// DENSO WAVE INCORPORATED
//   http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------
// Modified to work in node for this project (and some refactoring)
//---------------------------------------------------------------------

var QR8bitByte = require('./QR8bitByte');
var QRUtil = require('./QRUtil');
var QRPolynomial = require('./QRPolynomial');
var QRRSBlock = require('./QRRSBlock');
var QRBitBuffer = require('./QRBitBuffer');

function QRCode(typeNumber, errorCorrectLevel) {
	this.typeNumber = typeNumber;
	this.errorCorrectLevel = errorCorrectLevel;
	this.modules = null;
	this.moduleCount = 0;
	this.dataCache = null;
	this.dataList = [];
}

QRCode.prototype = {
	
	addData : function(data) {
		var newData = new QR8bitByte(data);
		this.dataList.push(newData);
		this.dataCache = null;
	},
	
	isDark : function(row, col) {
		if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
			throw new Error(row + "," + col);
		}
		return this.modules[row][col];
	},

	getModuleCount : function() {
		return this.moduleCount;
	},
	
	make : function() {
		// Calculate automatically typeNumber if provided is < 1
		if (this.typeNumber < 1 ){
			var typeNumber = 1;
			for (typeNumber = 1; typeNumber < 40; typeNumber++) {
				var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);

				var buffer = new QRBitBuffer();
				var totalDataCount = 0;
				for (var i = 0; i < rsBlocks.length; i++) {
					totalDataCount += rsBlocks[i].dataCount;
				}

				for (var x = 0; x < this.dataList.length; x++) {
					var data = this.dataList[x];
					buffer.put(data.mode, 4);
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
					data.write(buffer);
				}
				if (buffer.getLengthInBits() <= totalDataCount * 8)
					break;
			}
			this.typeNumber = typeNumber;
		}
		this.makeImpl(false, this.getBestMaskPattern() );
	},
	
	makeImpl : function(test, maskPattern) {
		
		this.moduleCount = this.typeNumber * 4 + 17;
		this.modules = new Array(this.moduleCount);
		
		for (var row = 0; row < this.moduleCount; row++) {
			
			this.modules[row] = new Array(this.moduleCount);
			
			for (var col = 0; col < this.moduleCount; col++) {
				this.modules[row][col] = null;//(col + row) % 3;
			}
		}
	
		this.setupPositionProbePattern(0, 0);
		this.setupPositionProbePattern(this.moduleCount - 7, 0);
		this.setupPositionProbePattern(0, this.moduleCount - 7);
		this.setupPositionAdjustPattern();
		this.setupTimingPattern();
		this.setupTypeInfo(test, maskPattern);
		
		if (this.typeNumber >= 7) {
			this.setupTypeNumber(test);
		}
	
		if (this.dataCache === null) {
			this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
		}
	
		this.mapData(this.dataCache, maskPattern);
	},

	setupPositionProbePattern : function(row, col)  {
		
		for (var r = -1; r <= 7; r++) {
			
			if (row + r <= -1 || this.moduleCount <= row + r) continue;
			
			for (var c = -1; c <= 7; c++) {
				
				if (col + c <= -1 || this.moduleCount <= col + c) continue;
				
				if ( (0 <= r && r <= 6 && (c === 0 || c === 6) ) || 
                     (0 <= c && c <= 6 && (r === 0 || r === 6) ) || 
                     (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
					this.modules[row + r][col + c] = true;
				} else {
					this.modules[row + r][col + c] = false;
				}
			}		
		}		
	},
	
	getBestMaskPattern : function() {
	
		var minLostPoint = 0;
		var pattern = 0;
	
		for (var i = 0; i < 8; i++) {
			
			this.makeImpl(true, i);
	
			var lostPoint = QRUtil.getLostPoint(this);
	
			if (i === 0 || minLostPoint >  lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
	
		return pattern;
	},
	
	createMovieClip : function(target_mc, instance_name, depth) {
	
		var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
		var cs = 1;
	
		this.make();

		for (var row = 0; row < this.modules.length; row++) {
			
			var y = row * cs;
			
			for (var col = 0; col < this.modules[row].length; col++) {
	
				var x = col * cs;
				var dark = this.modules[row][col];
			
				if (dark) {
					qr_mc.beginFill(0, 100);
					qr_mc.moveTo(x, y);
					qr_mc.lineTo(x + cs, y);
					qr_mc.lineTo(x + cs, y + cs);
					qr_mc.lineTo(x, y + cs);
					qr_mc.endFill();
				}
			}
		}
		
		return qr_mc;
	},

	setupTimingPattern : function() {
		
		for (var r = 8; r < this.moduleCount - 8; r++) {
			if (this.modules[r][6] !== null) {
				continue;
			}
			this.modules[r][6] = (r % 2 === 0);
		}
	
		for (var c = 8; c < this.moduleCount - 8; c++) {
			if (this.modules[6][c] !== null) {
				continue;
			}
			this.modules[6][c] = (c % 2 === 0);
		}
	},
	
	setupPositionAdjustPattern : function() {
	
		var pos = QRUtil.getPatternPosition(this.typeNumber);
		
		for (var i = 0; i < pos.length; i++) {
		
			for (var j = 0; j < pos.length; j++) {
			
				var row = pos[i];
				var col = pos[j];
				
				if (this.modules[row][col] !== null) {
					continue;
				}
				
				for (var r = -2; r <= 2; r++) {
				
					for (var c = -2; c <= 2; c++) {
					
						if (Math.abs(r) === 2 || 
                            Math.abs(c) === 2 ||
                            (r === 0 && c === 0) ) {
							this.modules[row + r][col + c] = true;
						} else {
							this.modules[row + r][col + c] = false;
						}
					}
				}
			}
		}
	},
	
	setupTypeNumber : function(test) {
	
		var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
	
		for (var i = 0; i < 18; i++) {
			mod = (!test && ( (bits >> i) & 1) === 1);
			this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
		}
	
		for (var x = 0; x < 18; x++) {
			mod = (!test && ( (bits >> x) & 1) === 1);
			this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
		}
	},
	
	setupTypeInfo : function(test, maskPattern) {
	
		var data = (this.errorCorrectLevel << 3) | maskPattern;
		var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
	
		// vertical		
		for (var v = 0; v < 15; v++) {
	
			mod = (!test && ( (bits >> v) & 1) === 1);
	
			if (v < 6) {
				this.modules[v][8] = mod;
			} else if (v < 8) {
				this.modules[v + 1][8] = mod;
			} else {
				this.modules[this.moduleCount - 15 + v][8] = mod;
			}
		}
	
		// horizontal
		for (var h = 0; h < 15; h++) {
	
			mod = (!test && ( (bits >> h) & 1) === 1);
			
			if (h < 8) {
				this.modules[8][this.moduleCount - h - 1] = mod;
			} else if (h < 9) {
				this.modules[8][15 - h - 1 + 1] = mod;
			} else {
				this.modules[8][15 - h - 1] = mod;
			}
		}
	
		// fixed module
		this.modules[this.moduleCount - 8][8] = (!test);
	
	},
	
	mapData : function(data, maskPattern) {
		
		var inc = -1;
		var row = this.moduleCount - 1;
		var bitIndex = 7;
		var byteIndex = 0;
		
		for (var col = this.moduleCount - 1; col > 0; col -= 2) {
	
			if (col === 6) col--;
	
			while (true) {
	
				for (var c = 0; c < 2; c++) {
					
					if (this.modules[row][col - c] === null) {
						
						var dark = false;
	
						if (byteIndex < data.length) {
							dark = ( ( (data[byteIndex] >>> bitIndex) & 1) === 1);
						}
	
						var mask = QRUtil.getMask(maskPattern, row, col - c);
	
						if (mask) {
							dark = !dark;
						}
						
						this.modules[row][col - c] = dark;
						bitIndex--;
	
						if (bitIndex === -1) {
							byteIndex++;
							bitIndex = 7;
						}
					}
				}
								
				row += inc;
	
				if (row < 0 || this.moduleCount <= row) {
					row -= inc;
					inc = -inc;
					break;
				}
			}
		}
		
	}

};

QRCode.PAD0 = 0xEC;
QRCode.PAD1 = 0x11;

QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
	
	var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
	
	var buffer = new QRBitBuffer();
	
	for (var i = 0; i < dataList.length; i++) {
		var data = dataList[i];
		buffer.put(data.mode, 4);
		buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
		data.write(buffer);
	}

	// calc num max data.
	var totalDataCount = 0;
	for (var x = 0; x < rsBlocks.length; x++) {
		totalDataCount += rsBlocks[x].dataCount;
	}

	if (buffer.getLengthInBits() > totalDataCount * 8) {
		throw new Error("code length overflow. (" + 
            buffer.getLengthInBits() + 
            ">" +  
            totalDataCount * 8 + 
            ")");
	}

	// end code
	if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
		buffer.put(0, 4);
	}

	// padding
	while (buffer.getLengthInBits() % 8 !== 0) {
		buffer.putBit(false);
	}

	// padding
	while (true) {
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD0, 8);
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD1, 8);
	}

	return QRCode.createBytes(buffer, rsBlocks);
};

QRCode.createBytes = function(buffer, rsBlocks) {

	var offset = 0;
	
	var maxDcCount = 0;
	var maxEcCount = 0;
	
	var dcdata = new Array(rsBlocks.length);
	var ecdata = new Array(rsBlocks.length);
	
	for (var r = 0; r < rsBlocks.length; r++) {

		var dcCount = rsBlocks[r].dataCount;
		var ecCount = rsBlocks[r].totalCount - dcCount;

		maxDcCount = Math.max(maxDcCount, dcCount);
		maxEcCount = Math.max(maxEcCount, ecCount);
		
		dcdata[r] = new Array(dcCount);
		
		for (var i = 0; i < dcdata[r].length; i++) {
			dcdata[r][i] = 0xff & buffer.buffer[i + offset];
		}
		offset += dcCount;
		
		var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
		var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);

		var modPoly = rawPoly.mod(rsPoly);
		ecdata[r] = new Array(rsPoly.getLength() - 1);
		for (var x = 0; x < ecdata[r].length; x++) {
            var modIndex = x + modPoly.getLength() - ecdata[r].length;
			ecdata[r][x] = (modIndex >= 0)? modPoly.get(modIndex) : 0;
		}

	}
	
	var totalCodeCount = 0;
	for (var y = 0; y < rsBlocks.length; y++) {
		totalCodeCount += rsBlocks[y].totalCount;
	}

	var data = new Array(totalCodeCount);
	var index = 0;

	for (var z = 0; z < maxDcCount; z++) {
		for (var s = 0; s < rsBlocks.length; s++) {
			if (z < dcdata[s].length) {
				data[index++] = dcdata[s][z];
			}
		}
	}

	for (var xx = 0; xx < maxEcCount; xx++) {
		for (var t = 0; t < rsBlocks.length; t++) {
			if (xx < ecdata[t].length) {
				data[index++] = ecdata[t][xx];
			}
		}
	}

	return data;

};

module.exports = QRCode;

},
};
const QR_CACHE=Object.create(null);
function qrRequire(name){name=name.replace(/^\.\//,"").replace(/\.js$/,"");if(!QR_CACHE[name]){const m={exports:{}};QR_CACHE[name]=m;QR_FACTORIES[name](qrRequire,m,m.exports);}return QR_CACHE[name].exports;}

const CARD_CSS="\n.lt-mks-sheet{display:grid;grid-template-columns:repeat(5,var(--lt-width));grid-template-rows:repeat(4,var(--lt-height));gap:2mm;width:max-content;align-content:start;margin:0 auto 8px}\n.lt-mks-slot{width:var(--lt-width);height:var(--lt-height)}\n.lt-mks-slot>.lt-mks-card{transform:scale(var(--lt-scale));transform-origin:top left}\n.lt-mks-card,.lt-mks-card *{box-sizing:border-box}\n.lt-mks-card{width:190px;height:98px;position:relative;overflow:hidden;background:#fff;border:1px solid #555;color:#111;display:flex;flex-direction:column;isolation:isolate;flex:none;font-family:Manrope,Arial,sans-serif;font-size:7px;break-inside:avoid;page-break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}\n.lt-mks-card:before{content:'';position:absolute;inset:0;background:var(--lt-agent);opacity:.19;clip-path:polygon(67% 0,100% 0,100% 100%,35% 100%);z-index:-1}\n.lt-mks-head{display:flex;align-items:center;justify-content:space-between;height:23px;flex:none;padding:2px 4px 1px;gap:2px}\n.lt-mks-brand{display:flex;align-items:center;gap:3px;min-width:0;font-weight:800}\n.lt-mks-logo{width:18px;height:18px;flex:none;object-fit:contain;border-radius:50%}\n.lt-mks-logo-fallback{display:grid;place-items:center;background:#10243a;color:#6ee7ff;font-size:7px}\n.lt-mks-brandcopy{min-width:0;max-width:76px;line-height:9px}\n.lt-mks-wordmark{font-size:7.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.lt-mks-slogan{font-size:5px;line-height:6px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.lt-mks-price{font-size:18px;line-height:1;font-weight:800;white-space:nowrap;color:var(--lt-price)}\n.lt-mks-price small{font-size:8px;vertical-align:top}\n.lt-mks-body{display:grid;grid-template-columns:minmax(0,1fr) 63px;gap:3px;padding:0 3px;flex:1;min-height:0}\n.lt-mks-left{display:flex;flex-direction:column;min-width:0;justify-content:space-between;padding-bottom:2px}\n.lt-mks-creds{display:grid;grid-template-columns:minmax(0,1fr);height:23px;flex:none;align-items:center;text-align:center;border-bottom:1px solid #777}\n.lt-mks-creds.dual{grid-template-columns:repeat(2,minmax(0,1fr))}\n.lt-mks-creds.dual>div+div{border-left:1px solid #888}\n.lt-mks-label{border-bottom:1px solid #888;font-size:6px;font-weight:800;line-height:7px}\n.lt-mks-code{font-size:14px;font-weight:800;line-height:13px;overflow-wrap:anywhere;overflow:hidden}\n.lt-mks-creds.dual .lt-mks-code{font-size:11px}\n.lt-mks-code.long,.lt-mks-creds.dual .lt-mks-code.long{font-size:7px;line-height:7px}\n.lt-mks-code.extra-long,.lt-mks-creds.dual .lt-mks-code.extra-long{font-size:6px;line-height:7px}\n.lt-mks-meta{font-size:6px;line-height:7px;font-weight:600;text-align:center}\n.lt-mks-limits{display:flex;border:.5px solid #aaa;margin-top:1px;line-height:6px}\n.lt-mks-limits>div{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;overflow-wrap:anywhere}\n.lt-mks-limits>div+div{border-left:.5px solid #aaa}\n.lt-mks-limits span{font-size:5px}.lt-mks-limits strong{font-size:6px;line-height:7px}\n.lt-mks-how{font-size:5.5px;line-height:6px;text-align:center;overflow-wrap:anywhere}\n.lt-mks-left.unlimited{justify-content:flex-start}.lt-mks-left.unlimited .lt-mks-meta{margin-top:6px}\n.lt-mks-left.unlimited .lt-mks-how{margin-top:5px;font-size:6.2px;line-height:7.2px;font-weight:600}\n.lt-mks-right{display:flex;align-items:center;justify-content:center;gap:2px;align-self:center}\n.lt-mks-qr{width:55px;height:55px;display:block;flex:none;object-fit:contain;background:#fff;image-rendering:pixelated}\n.lt-mks-qr-label{writing-mode:vertical-rl;text-orientation:mixed;font-size:5px;line-height:6px;font-weight:800;white-space:nowrap}\n.lt-mks-footer{background:var(--lt-price);color:var(--lt-ink);height:10px;flex:none;display:flex;justify-content:space-between;align-items:center;font-size:7px;font-weight:800;line-height:8px;padding:1px 4px;gap:3px;white-space:nowrap}\n.lt-mks-footer span{min-width:0;overflow:hidden;text-overflow:ellipsis}.lt-mks-footer span:last-child{text-align:right}\n@media print{.lt-mks-sheet{margin:0 auto;break-after:page;page-break-after:always}.lt-mks-sheet:last-child{break-after:auto;page-break-after:auto}}\n";
// Stable agent palette without a schema change.
const AGENT_COLORS=['#0F766E','#1D4ED8','#6D28D9','#B45309','#BE185D','#15803D','#B91C1C','#0369A1','#4338CA','#A21CAF'];
function agentColor(key){
 if(!key)return '#475569';
 let h=2166136261;
 for(const c of String(key)){h=Math.imul(h^c.codePointAt(0),16777619);}
 return AGENT_COLORS[(h>>>0)%AGENT_COLORS.length];
}
function agentTint(color){
 return '#'+color.slice(1).match(/../g).map(c=>Math.round(255*.76+parseInt(c,16)*.24).toString(16).padStart(2,'0')).join('');
}
function readableInk(color){
 const rgb=color.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?'#111':'#fff';
}
const COLORS={1000:'#FF1493',2000:'#8B008B',3000:'#b91c1c',5000:'#FF4500',10000:'#E65100',15000:'#228B22',20000:'#008000',30000:'#FF00FF',60000:'#E60C00',70000:'#FF0000'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr=x=>Array.isArray(x)?x:[];
const str=x=>String(x??'');
const present=x=>x!==undefined&&x!==null&&x!=='';
const money=x=>present(x)&&Number.isFinite(Number(x))?Number(x).toLocaleString('id-ID',{maximumFractionDigits:0}):'-';
const units={MINUTES:'MENIT',HOURS:'JAM',DAYS:'HARI',WEEKS:'MINGGU',MONTHS:'BULAN'};
function timeFormat(n,u){return present(n)&&Number.isFinite(Number(n))&&units[u]?Number(n)+' '+units[u]:'-';}
const unlimited=n=>!present(n)||Number(n)===0||str(n).toUpperCase()==='UNLIMITED';
function quotaFormat(n){if(unlimited(n))return 'UNLIMITED';if(!present(n)||!Number.isFinite(Number(n))||Number(n)<0)return '-';const b=Number(n);const i=Math.max(0,Math.min(4,Math.floor(Math.log(b)/Math.log(1024))));return Number((b/1024**i).toFixed(2))+' '+['B','KB','MB','GB','TB'][i];}
function normalize(v,mode,profiles,agent){
 const p=mode==='admin'?v.profile||{}:{};
 
 const code=str(v.code), pass=present(v.password)?str(v.password):(v.voucherType==='different'?'':code);
 const validity=mode==='admin'?timeFormat(p.validityValue,p.validityUnit):(()=>{const m=str(v.validity).match(/^(\d+)\s+(\w+)$/);return m?timeFormat(m[1],m[2]):'-';})();
 const src=mode==='admin'?p:v;
 const duration=unlimited(src.usageDuration)?'UNLIMITED':timeFormat(src.usageDuration,src.usageDurationUnit);
 return {id:str(v.id),code,pass,type:v.voucherType,status:str(v.status),batch:str(v.batchCode),profile:str(mode==='admin'?p.name:v.profileName)||'-',
  price:mode==='admin'?p.sellingPrice:v.sellingPrice,validity,duration,quota:quotaFormat(src.usageQuota),
  
  agent:mode==='agent'?(str(agent?.name)||'Agen tidak diketahui'):(str(v.agent?.name)||(v.agentId?'Agen tidak diketahui':'Pusat / Admin')),
  agentKey: mode==='agent'?(str(agent?.id)||str(agent?.name).trim().toLowerCase()):(str(v.agent?.id)||str(v.agentId)||str(v.agent?.name).trim().toLowerCase())};
}
function voucherURL(v){
 if(!v.code||!v.pass)throw new Error('Voucher tanpa kredensial lengkap tidak dapat dicetak.');
 const url=new URL(v.loginURL||'http://loyaltech.gtlo/login');url.searchParams.set('username',v.code);url.searchParams.set('password',v.pass);
 return url.toString();
}
function qrMatrix(v){const q=new (qrRequire('index'))(-1,qrRequire('QRErrorCorrectLevel').M);q.addData(voucherURL(v));q.make();return q.modules;}
function qrImage(v){
 const m=qrMatrix(v),n=m.length,cell=Math.max(4,Math.floor(320/(n+8)));
 const c=document.createElement('canvas');c.width=c.height=(n+8)*cell;
 const ctx=c.getContext('2d');if(!ctx)throw new Error('Canvas tidak tersedia');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';
 m.forEach((r,y)=>r.forEach((b,x)=>{if(b)ctx.fillRect((x+4)*cell,(y+4)*cell,cell,cell);}));
 return c.toDataURL('image/png');
}
const safeImage=x=>/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(str(x))?x:'';
const validColor=x=>/^#[0-9a-f]{6}$/i.test(str(x))?x:null;
function renderCard(v,company,image){
 const cfg=company.preferences||{};
 const color=validColor(cfg.priceColors?.[String(v.price)])||COLORS[v.price]||'#BA68C8';
 const ac=validColor(cfg.agentColors?.[v.agentKey])||agentColor(v.agentKey);
 const logo=safeImage(company.logo);
 const brand=cfg.wifiName||'LOYAL TECH WiFi';
 const slogan=cfg.slogan??'Internet Cepat, Harga Hemat';
 const host=new URL(v.loginURL||'http://loyaltech.gtlo/login').host;
 const limits=[['KUOTA',v.quota],['DURASI',v.duration]].filter(([,x])=>x&&x!=='UNLIMITED'&&x!=='-');
 const dual=v.type==='different'||v.code!==v.pass;
 // Preserve the original side-by-side credentials for short codes. For longer
 // credentials use the full width of the left column, without splitting a code.
 const stacked=dual&&Math.max(v.code.length,v.pass.length)>8;
 // Use otherwise empty vertical space for the most common short single-code
 // vouchers, without changing the original card or the dual/limited layouts.
 const roomySingle=!dual&&v.code.length>0&&v.code.length<=8&&limits.length===0;
 const roomyCodeSize=Math.min(20,(/^\d+$/.test(v.code)?120:88)/Math.max(1,v.code.length)).toFixed(2);
 const code=(label,value,dual)=>'<div><div class="lt-mks-label">'+label+'</div><div class="lt-mks-code'+(value.length>(dual?16:20)?' extra-long':value.length>(dual?8:12)?' long':'')+'"'+(stacked?' style="--lt-code-size:'+Math.min(7.2,96/Math.max(1,value.length)).toFixed(2)+'px"':'')+'>'+esc(value)+'</div></div>';
 const qr=safeImage(image);if(!qr)throw new Error('QR tidak berhasil dibuat.');
 return '<article class="lt-mks-card"'+(roomySingle?' data-roomy-single="true"':'')+' style="'+(roomySingle?'--lt-roomy-code-size:'+roomyCodeSize+'px;':'')+'--lt-price:'+color+';--lt-ink:'+readableInk(color)+';--lt-agent:'+ac+';--lt-agent-tint:'+agentTint(ac)+'">'+
 '<div class="lt-mks-head"><div class="lt-mks-brand">'+(logo?'<img class="lt-mks-logo" src="'+esc(logo)+'" alt="">':'<span class="lt-mks-logo lt-mks-logo-fallback">LT</span>')+
 '<div class="lt-mks-brandcopy"><div class="lt-mks-wordmark">'+esc(brand)+'</div>'+(slogan?'<div class="lt-mks-slogan">'+esc(slogan)+'</div>':'')+'</div></div><div class="lt-mks-price"><small>Rp </small>'+money(v.price)+'</div></div>'+
 '<div class="lt-mks-body"><div class="lt-mks-left'+(limits.length?'':' unlimited')+'"><div class="lt-mks-creds'+(dual?' dual':'')+(stacked?' stacked':'')+'">'+code(dual?'USERNAME':'VOUCHER',v.code,dual)+(dual?code('PASSWORD',v.pass,dual):'')+'</div>'+
 '<div class="lt-mks-meta">MASA AKTIF: '+esc(limits.length?v.validity:v.validity.replace(/^(\d+) (\S+)$/,(_,n,u)=>n+'-'+u[0]+u.slice(1).toLowerCase()))+(limits.length?'<div class="lt-mks-limits">'+limits.map(([label,value])=>'<div><span>'+label+'</span><strong>'+esc(value)+'</strong></div>').join('')+'</div>':'')+'</div>'+
 '<div class="lt-mks-how">Hubungkan ke WiFi '+esc(brand==='LOYAL TECH WiFi'?'Loyal Tech':brand)+'<br>Buka browser: '+esc(host)+'</div></div>'+
 '<div class="lt-mks-right"><img class="lt-mks-qr" src="'+qr+'" alt="QR login"><div class="lt-mks-qr-label">SCAN UNTUK LOGIN</div></div></div>'+
 '<div class="lt-mks-footer"><span>CS: '+esc(cfg.csPhone||company.phone||'0852 5666 4372')+'</span><span>AGEN: '+esc(v.agent)+'</span></div></article>';
}
// Each sheet has an explicit physical printable-area frame. An inner card
// is uniformly scaled, never stretched; mobile/narrow aspect reflows the body.
const LAYOUT_CSS=`
.lt-mks-sheet{display:block;width:var(--lt-print-width);height:var(--lt-print-height);margin:0;position:relative;box-sizing:border-box;overflow:visible}
.lt-mks-grid{display:grid;grid-template-columns:repeat(var(--lt-columns),var(--lt-width));grid-template-rows:repeat(var(--lt-rows),var(--lt-height));gap:var(--lt-gap-y) var(--lt-gap-x);position:absolute;left:var(--lt-left);top:var(--lt-top);width:max-content;margin:0;align-content:start}
.lt-mks-slot{position:relative;break-inside:avoid;page-break-inside:avoid}
.lt-mks-slot>.lt-mks-card{width:var(--lt-base-width);height:var(--lt-base-height);transform:scale(var(--lt-scale));transform-origin:top left}
.lt-mks-grid.lt-fit .lt-mks-head{height:25px}
.lt-mks-grid.lt-fit .lt-mks-brandcopy{max-width:100px}
.lt-mks-grid.lt-fit .lt-mks-left{justify-content:space-evenly}
.lt-mks-grid.lt-fit .lt-mks-left.unlimited{justify-content:space-evenly}
.lt-mks-grid.lt-fit .lt-mks-left.unlimited .lt-mks-meta,.lt-mks-grid.lt-fit .lt-mks-left.unlimited .lt-mks-how{margin-top:0}
.lt-mks-grid.lt-fit .lt-mks-creds{height:auto;min-height:25px}
.lt-mks-grid.lt-fit .lt-mks-meta{font-size:7px;line-height:9px}
.lt-mks-grid.lt-fit .lt-mks-how{font-size:7px;line-height:8px}
.lt-mks-grid.lt-fit .lt-mks-limits{line-height:8px}
.lt-mks-grid.lt-fit .lt-mks-limits span{font-size:6px}
.lt-mks-grid.lt-fit .lt-mks-limits strong{font-size:7px;line-height:8px}
.lt-mks-grid.lt-fit .lt-mks-body{grid-template-columns:minmax(0,1fr) 72px}
.lt-mks-grid.lt-fit .lt-mks-qr{width:var(--lt-fit-qr);height:var(--lt-fit-qr);max-width:none}
.lt-mks-grid.lt-fit .lt-mks-footer{height:12px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-head{height:33px;align-items:center}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-brand{min-width:0;flex:1}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-brandcopy{max-width:none}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-price{font-size:15px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-body{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;gap:2px;padding-bottom:2px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-right{padding:2px 0}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-qr{width:55px;height:55px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-meta{font-size:6px;line-height:7px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-how{font-size:6px;line-height:7px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-creds{height:auto;min-height:20px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-head .lt-mks-logo{width:16px;height:16px}
.lt-mks-grid.lt-fit.lt-tall .lt-mks-wordmark{white-space:normal;overflow-wrap:anywhere}
.lt-mks-grid .lt-mks-creds.dual.stacked{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto;height:auto;min-height:28px}
.lt-mks-grid .lt-mks-creds.dual.stacked>div+div{border-left:0;border-top:1px solid #888}
.lt-mks-grid .lt-mks-creds.dual.stacked .lt-mks-code{font-size:var(--lt-code-size);line-height:8px;white-space:nowrap;overflow-wrap:normal;overflow:visible}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-head{height:29px;padding:3px 4px 2px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-logo{width:22px;height:22px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-brandcopy{max-width:82px;line-height:10px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-wordmark{font-size:8.5px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-slogan{font-size:6px;line-height:7px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-price{font-size:20px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-price small{font-size:9px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-body{grid-template-columns:minmax(0,1fr) 88px;gap:2px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-left.unlimited{justify-content:space-evenly;padding:2px 0;gap:2px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-creds{min-height:34px;padding-bottom:2px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-label{font-size:8px;line-height:10px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-code{font-size:var(--lt-roomy-code-size);line-height:1.1;white-space:nowrap;overflow-wrap:normal}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-meta{font-size:8.5px;line-height:11px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-how{font-size:8px;line-height:10px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-qr{width:78px;height:78px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-qr-label{font-size:6px;line-height:7px}
.lt-mks-grid.lt-roomy [data-roomy-single] .lt-mks-footer{height:14px;font-size:7.5px;line-height:9px}
.lt-mks-grid.lt-plain .lt-mks-card:before{display:none}
.lt-mks-grid.lt-plain .lt-mks-footer{background:white;color:var(--lt-price);border-top:1px solid var(--lt-price)}
.lt-mks-grid.lt-no-border .lt-mks-card{border-color:transparent}
.lt-mks-grid.lt-cut .lt-mks-slot{outline:0.3pt dashed #555}
@media screen{.lt-mks-sheet{margin:0 auto 12px;outline:1px solid #bbb}}
@media print{.lt-mks-sheet{margin:0;outline:none;break-after:page;page-break-after:always}.lt-mks-sheet:last-child{break-after:auto;page-break-after:auto}}
`;
function printDocument(vouchers,company,makeImage=qrImage,paper){
 const l=calculatePrintLayout(paper),o=l.options;
 const cards=vouchers.map(v=>{const row={...v,loginURL:company.preferences?.loginURL||'http://loyaltech.gtlo/login'};return renderCard(row,company,makeImage(row));});
 const roomy=o.mode==='fit'&&o.autoFit&&!l.portraitCard&&l.baseHeight>=136&&l.baseWidth>=189;
 const gridClass='lt-mks-grid'+(o.mode==='fit'&&o.autoFit?' lt-fit':'')+(l.portraitCard?' lt-tall':'')+(!o.background?' lt-plain':'')+(!o.border?' lt-no-border':'')+(o.cutLines?' lt-cut':'')+(roomy?' lt-roomy':'');
 let sheets='';
 for(let i=0;i<cards.length;i+=l.perPage)sheets+='<section class="lt-mks-sheet"><div class="'+gridClass+'">'+cards.slice(i,i+l.perPage).map(card=>'<div class="lt-mks-slot">'+card+'</div>').join('')+'</div></section>';
 const mm=n=>Number(n.toFixed(5))+'mm';
 const root='--lt-print-width:'+mm(l.printableWidth-PAGE_GUARD_MM)+';--lt-print-height:'+mm(l.printableHeight-PAGE_GUARD_MM)+';--lt-width:'+mm(l.width)+';--lt-height:'+mm(l.height)+';--lt-base-width:'+l.baseWidth+'px;--lt-base-height:'+l.baseHeight+'px;--lt-scale:'+l.scale+';--lt-fit-qr:'+Math.min(62,l.baseHeight-40)+'px;--lt-columns:'+l.columns+';--lt-rows:'+l.rows+';--lt-gap-x:'+mm(o.gapX)+';--lt-gap-y:'+mm(o.gapY)+';--lt-left:'+mm(Math.max(0,l.offsetX-PAGE_GUARD_MM/2))+';--lt-top:'+mm(Math.max(0,l.offsetY-PAGE_GUARD_MM/2));
 return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>MKS Loyal Tech - '+esc(o.paper)+'</title><style>@page{size:'+mm(l.pageWidth)+' '+mm(l.pageHeight)+';margin:'+mm(o.marginTop)+' '+mm(o.marginRight)+' '+mm(o.marginBottom)+' '+mm(o.marginLeft)+'}:root{'+root+'}html,body{margin:0;padding:0;background:#fff;color:#111}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}@media screen{body{padding:8px;min-width:calc(var(--lt-print-width) + 16px);width:max-content;margin:auto}}'+CARD_CSS+LAYOUT_CSS+'@font-face{font-family:Manrope;src:url('+MKS_MANROPE_DATA+') format("woff");font-style:normal;font-weight:200 800;font-display:block}</style></head><body>'+sheets+'</body></html>';
}

export const MKS_ID='lt-mks-f4-native-v42';
export const MKS_NAME='MKS Loyal Tech WiFi V4.6';
export function paperDimensions(paper='F4'){
 const l=calculatePrintLayout(paper);
 return {width:l.width*96/25.4,height:l.height*96/25.4,scale:l.scale,pageWidth:l.pageWidth};
}
export function readPaperPreference(role){
 try{return localStorage.getItem('lt-mks-paper-'+role)==='A4'?'A4':'F4';}catch{return 'F4';}
}
export function savePaperPreference(role,paper){
 paperDimensions(paper);try{localStorage.setItem('lt-mks-paper-'+role,paper);}catch{}
}
export {agentColor};
export {qrMatrix, normalize, printDocument, voucherURL};
export async function printMksNative(vouchers, mode, agent, company, logoURL, loadPreferences, paper, action="print") {
 if(!vouchers.length || vouchers.length>500)throw new Error('Pilih 1–500 voucher pada halaman aktif.');
 const rows=vouchers.map(v=>normalize(v,mode,[],agent));
 calculatePrintLayout(paper);
 if(rows.some(v=>!v.id)||new Set(rows.map(v=>v.id)).size!==rows.length)throw new Error('Data voucher tidak lengkap atau duplikat. Muat ulang daftar voucher.');
 if(rows.some(v=>!v.code||!v.pass||v.code.length>24||v.pass.length>24))throw new Error('Kredensial voucher tidak lengkap atau melebihi 24 karakter.');
 const win=window.open('','_blank');
 if(!win)throw new Error('Izinkan popup browser untuk mencetak.');
 try{
  win.opener=null;
  win.document.body.textContent='Menyiapkan voucher MKS…';
  const info={phone:company?.phone,logo:'',preferences:loadPreferences?await loadPreferences():{}};
  if(logoURL){
   try{
    const url=new URL(logoURL,location.origin);
    if(url.origin===location.origin && /^\/(?:salfanet\/)?(?:api\/)?uploads\/logos\/[A-Za-z0-9_.%~-]+$/.test(url.pathname)){
     const res=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
     if(res.ok && /^image\/(png|jpeg|gif|webp)(;|$)/.test(res.headers.get('content-type')||'')){
      const blob=await res.blob();
      if(blob.size<=1048576)info.logo=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(safeImage(r.result));r.onerror=reject;r.readAsDataURL(blob);});
     }
    }
   }catch{}
  }
  if(win.closed)throw new Error('Jendela cetak ditutup sebelum siap.');
  win.document.open();win.document.write(printDocument(rows,info,qrImage,paper));win.document.close();
  await Promise.all([...win.document.images].map(img=>img.decode()));
   await win.document.fonts.load('700 6pt Manrope');
   await win.document.fonts.ready;
  if(!win.closed){win.focus();if(action==='print')win.print();}
 }catch(e){win.close();throw e;}
}



export function previewMksAgent(name,id,color,preferences={}){
 const v={id:'preview',code:'812613',pass:'812613',type:'same',price:3000,validity:'1 HARI',duration:'UNLIMITED',quota:'UNLIMITED',agent:name||'Agen',agentKey:id||'preview',loginURL:preferences.loginURL||'http://loyaltech.gtlo/login'};
 const company={preferences:{...preferences,agentColors:{[v.agentKey]:color||agentColor(v.agentKey)}}};
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'"><style>body{margin:0;background:white}'+CARD_CSS+'@font-face{font-family:Manrope;src:url('+MKS_MANROPE_DATA+') format("woff");font-weight:200 800}</style></head><body>'+renderCard(v,company,qrImage(v))+'</body></html>';
}
