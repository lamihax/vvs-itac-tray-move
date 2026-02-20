// var fakeClusterSession = {
//     touch: function () {

//     },
//     get: function () {
//         return {
//             sessionId: 1508956914273414,
//             persId: 49,
//             locale: "en_US"
//         }
//     },
//     getShiftedNodes: function () {
//         return [{
//             get: function () {
//                 return 'http://tua1-sv03003.vnet.valeo.com:8080'
//             }
//         }]
//     },
//     getCluster: function () {
//         return {
//             get: function () {
//                 return 'TUA1-PiTAC';
//             }
//         }
//     }
// };

Ext.define('Vvs.itac.tray.move.view.MainModel', {
    extend: 'Ext.app.ViewModel',
    alias: 'viewmodel.vvs-itac-tray-move-main',

    data: {
        stationNumber: 'TUA1-GEN6501-070-01',
        oldTrayNumber: '',
        newTrayNumber: '',
        oldTraySerialLockStates: [],
        newTraySerialLockStates: [],
        progressValue: 0,
        progressText: 'Ready.',
        isMoving: false
    },

    formulas: {
        progressPercent: function (get) {
            var value = Number(get('progressValue') || 0);
            value = Math.max(0, Math.min(1, value));
            return Math.round(value * 100);
        },

        progressLabel: function (get) {
            return (get('progressText') || '') +
                ' (' + get('progressPercent') + '%)';
        },

        canMove: function (get) {
            var stationNumber = (get('stationNumber') || '').trim(),
                oldTrayNumber = (get('oldTrayNumber') || '').trim(),
                newTrayNumber = (get('newTrayNumber') || '').trim();

            return !get('isMoving') &&
                !!stationNumber &&
                !!oldTrayNumber &&
                !!newTrayNumber &&
                oldTrayNumber !== newTrayNumber;
        }
    }
});
