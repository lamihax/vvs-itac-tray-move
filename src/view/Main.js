Ext.define('Vvs.itac.tray.move.view.Main', {

    extend: 'Ext.Container',

    xtype: 'vvs-itac-tray-move-main',

    requires: [
        'Ext.Progress',
        'Ext.field.Panel',
        'Ext.field.Text',
        'Ext.layout.VBox',
        'Vvs.itac.tray.move.view.MainController',
        'Vvs.itac.tray.move.view.MainModel'
    ],

    controller: {
        type: 'vvs-itac-tray-move-main'
    },

    viewModel: {
        type: 'vvs-itac-tray-move-main'
    },

    listeners: {
        painted: 'onMainPainted'
    },

    cls: 'vvs-itac-tray-move-main',
    padding: 16,
    layout: {
        type: 'vbox',
        pack: 'center',
        align: 'center'
    },

    items: [{
        xtype: 'fieldpanel',
        userCls: 'vvs-itac-tray-move-main-card',
        width: '100%',
        maxWidth: 460,
        shadow: true,
        bodyPadding: 20,
        defaults: {
            labelAlign: 'top',
            clearable: true
        },
        items: [{
            xtype: 'component',
            userCls: 'vvs-itac-tray-move-main-header',
            html: [
                '<h2 class="vvs-itac-tray-move-main-title">Carrier Move</h2>',
                '<p class="vvs-itac-tray-move-main-subtitle">',
                'Enter source and destination carrier numbers',
                '</p>'
            ].join('')
        }, {
            xtype: 'textfield',
            reference: 'stationNumberField',
            name: 'stationNumber',
            label: 'Station Number',
            placeholder: 'e.g. TUA1-GEN602-020-01',
            bind: {
                value: '{stationNumber}'
            },
            listeners: {
                action: 'onStationNumberAction'
            }
        }, {
            xtype: 'textfield',
            reference: 'oldTrayNumberField',
            name: 'oldTrayNumber',
            label: 'Old Carrier Number',
            placeholder: 'e.g. TRAY-000123',
            bind: {
                value: '{oldTrayNumber}'
            },
            listeners: {
                action: 'onOldTrayNumberAction'
            }
        }, {
            xtype: 'textfield',
            reference: 'newTrayNumberField',
            name: 'newTrayNumber',
            label: 'New Carrier Number',
            placeholder: 'e.g. TRAY-000987',
            bind: {
                value: '{newTrayNumber}'
            },
            listeners: {
                action: 'onNewTrayNumberAction'
            }
        }, {
            xtype: 'progress',
            userCls: 'vvs-itac-tray-move-main-progress',
            animate: true,
            bind: {
                value: '{progressValue}',
                text: '{progressLabel}'
            },
        }],
        buttons: ['->', {
            text: 'Move',
            ui: 'action',
            iconCls: 'x-fa fa-exchange-alt',
            userCls: 'vvs-itac-tray-move-main-move-button',
            handler: 'onMoveTap',
            bind: {
                disabled: '{!canMove}',
                text: '{isMoving ? "Moving..." : "Move"}'
            }
        }, '->']
    }]
});
