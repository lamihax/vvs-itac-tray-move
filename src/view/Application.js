
var DEV = 1;

Ext.define('Vvs.itac.tray.move.view.Application', {

    extend: 'Vvs.itac.clientapi.view.Application',

    cls: 'vvs-itac-packing-client',

    requires: [
        'Vvs.itac.clientapi.view.application.Tbar',
        'Vvs.itac.tray.move.view.Main'
    ],

    items: [{
        xtype: 'panel',
        flex: 1,
        layout: 'fit',
        tbar: {
            xtype: 'vvs-itac-clientapi-application-tbar',
            title: 'CARRIER MOVE'
        },
        items: [{
            xtype: 'vvs-itac-tray-move-main'
        }]
    }]
});