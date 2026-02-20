Ext.define('Vvs.itac.tray.move.view.MainController', {
    extend: 'Ext.app.ViewController',
    alias: 'controller.vvs-itac-tray-move-main',
    requires: [
        'Ext.MessageBox',
        'Ext.String',
        'Vvs.itac.imsapi.model.EquAssignSerialNumberToCarrierApi',
        'Vvs.itac.imsapi.model.EquGetCarrierAssignedApi',
        'Vvs.itac.imsapi.model.EquRemoveSerialNumberFromCarrierApi',
        'Vvs.itac.imsapi.model.TrGetSerialNumberInfoApi',
        'Vvs.itac.imsapi.utils.Msg'
    ],
    hasInitialFocus: false,
    suppressOldCarrierActionUntil: 0,

    onMainPainted: function () {
        var targetField;

        if (this.hasInitialFocus) {
            return;
        }

        targetField = this.getFirstEmptyField();

        if (!targetField) {
            targetField = this.lookup('stationNumberField');
        }

        if (!targetField) {
            return;
        }

        targetField.focus();
        this.hasInitialFocus = true;
    },

    getFirstEmptyField: function () {
        var vm = this.getViewModel(),
            fieldConfigs = [{
                value: vm.get('stationNumber'),
                ref: 'stationNumberField'
            }, {
                value: vm.get('oldTrayNumber'),
                ref: 'oldTrayNumberField'
            }, {
                value: vm.get('newTrayNumber'),
                ref: 'newTrayNumberField'
            }],
            firstEmpty = fieldConfigs.find(function (fieldConfig) {
                return !(fieldConfig.value || '').trim();
            });

        return firstEmpty ? this.lookup(firstEmpty.ref) : null;
    },

    onStationNumberAction: function () {
        var oldTrayNumberField = this.lookup('oldTrayNumberField');

        if (oldTrayNumberField) {
            oldTrayNumberField.focus();
        }
    },

    onOldTrayNumberAction: function () {
        if (Date.now() < this.suppressOldCarrierActionUntil) {
            return;
        }

        var newTrayNumberField = this.lookup('newTrayNumberField');

        if (newTrayNumberField) {
            newTrayNumberField.focus();
        }
    },

    onNewTrayNumberAction: function () {
        if (this.getViewModel().get('canMove')) {
            this.onMoveTap();
        }
    },

    onMoveTap: function () {
        var me = this,
            vm = me.getViewModel(),
            stationNumber = (vm.get('stationNumber') || '').trim(),
            oldTrayNumber = (vm.get('oldTrayNumber') || '').trim(),
            newTrayNumber = (vm.get('newTrayNumber') || '').trim(),
            clusterSession = vm.get('clusterSession');


        if (!stationNumber || !oldTrayNumber || !newTrayNumber) {
            Ext.Msg.alert('Validation', 'Station number and both carrier numbers are required.');
            return;
        }

        if (oldTrayNumber === newTrayNumber) {
            Ext.Msg.alert('Validation', 'Old and new carrier number must be different.');
            return;
        }

        if (!clusterSession) {
            Ext.Msg.alert('Validation', 'Cluster session is missing.');
            return;
        }

        vm.set('isMoving', true);
        me.setProgress(0.05, 'Starting carrier validation...');

        me.setProgress(0.10, 'Loading old carrier...');
        me.fetchTrayData(stationNumber, oldTrayNumber, clusterSession, 'old')
            .then(function (oldTrayData) {
                var serialAssignments = oldTrayData.serialAssignments || [];

                if (oldTrayData.isEmpty) {
                    throw new Error(
                        'Old carrier "' + Ext.String.htmlEncode(oldTrayNumber) + '" is empty.'
                    );
                }

                if (!oldTrayData.carrierMain || oldTrayData.carrierMain.length === 0) {
                    throw new Error(
                        'Old carrier not found: "' + Ext.String.htmlEncode(oldTrayNumber) + '".'
                    );
                }

                if (!serialAssignments.length) {
                    throw new Error(
                        'Old carrier "' + Ext.String.htmlEncode(oldTrayNumber) + '" is empty.'
                    );
                }

                me.setProgress(0.22, 'Checking old carrier lock states 0/' + serialAssignments.length + '...');
                return me.fetchSerialLockStates(stationNumber, serialAssignments, clusterSession, {
                    onProgress: function (done, total) {
                        var start = 0.22,
                            end = 0.34,
                            ratio = total ? (done / total) : 1;

                        me.setProgress(
                            start + ((end - start) * ratio),
                            'Checking old carrier lock states ' + done + '/' + total + '...'
                        );
                    }
                })
                    .then(function (serialLockStates) {
                        var lockedCount = serialLockStates.filter(function (record) {
                            return String(record.lockState) === '-1';
                        }).length;

                        vm.set('oldTraySerialLockStates', serialLockStates);

                        if (lockedCount) {
                            throw new Error(
                                'Old carrier contains locked parts and can not be moved.'
                            );
                        }

                        return {
                            oldTrayData: oldTrayData,
                            oldTraySerials: serialAssignments,
                            oldTraySerialCount: serialAssignments.length,
                            oldLockedCount: lockedCount
                        };
                    });
            })
            .then(function (moveContext) {
                me.setProgress(0.35, 'Loading new carrier...');
                return me.fetchTrayData(stationNumber, newTrayNumber, clusterSession, 'new')
                    .then(function (newTrayData) {
                        moveContext.newTrayData = newTrayData;
                        return moveContext;
                    });
            })
            .then(function (moveContext) {
                var newTrayData = moveContext.newTrayData,
                    newTraySerials = newTrayData.serialAssignments || [];

                if (newTrayData.isEmpty && (!newTrayData.carrierMain || newTrayData.carrierMain.length === 0)) {
                    newTrayData.carrierMain = [{
                        EQUIPMENT_NUMBER: newTrayNumber,
                        EQUIPMENT_INDEX: '-1',
                        INDEX: '-1'
                    }];
                }

                if (!newTrayData.isEmpty && (!newTrayData.carrierMain || newTrayData.carrierMain.length === 0)) {
                    throw new Error(
                        'New carrier not found: "' + Ext.String.htmlEncode(newTrayNumber) + '".'
                    );
                }

                if (!newTraySerials.length) {
                    // return_value 1 means destination carrier has no assigned serials.
                    return moveContext;
                }

                me.setProgress(0.50, 'Waiting for confirmation to empty new carrier...');
                return me.confirmEmptyNewTray(newTrayNumber, newTraySerials.length)
                    .then(function () {
                        me.setProgress(0.50, 'Checking new carrier lock states (0/' + newTraySerials.length + ')...');
                        return me.fetchSerialLockStates(stationNumber, newTraySerials, clusterSession, {
                            onProgress: function (done, total) {
                                var start = 0.50,
                                    end = 0.62,
                                    ratio = total ? (done / total) : 1;

                                me.setProgress(
                                    start + ((end - start) * ratio),
                                    'Checking new carrier lock states (' + done + '/' + total + ')...'
                                );
                            }
                        });
                    })
                    .then(function (newTrayLockStates) {
                        var lockedSerials = newTrayLockStates.filter(function (record) {
                            return String(record.lockState) === '-1';
                        });

                        vm.set('newTraySerialLockStates', newTrayLockStates);

                        if (lockedSerials.length) {
                            throw new Error(
                                'New carrier contains locked parts and can not be emptied.'
                            );
                        }
                    })
                    .then(function () {
                        me.setProgress(0.70, 'Emptying new carrier...');
                        return me.emptyTray(
                            stationNumber,
                            newTrayData.carrierMain[0],
                            newTraySerials,
                            clusterSession
                        ).then(function () {
                            moveContext.newTrayNeedsEmpty = true;
                            moveContext.newTraySerialCount = newTraySerials.length;
                            moveContext.newTrayData.serialAssignments = [];
                            return moveContext;
                        });
                    });
            })
            .then(function (moveContext) {
                vm.set('newTraySerialLockStates', moveContext.newTrayData.serialAssignments || []);

                me.setProgress(0.78, 'Moving serials between carriers...');
                return me.moveTraySerials(
                    stationNumber,
                    moveContext.oldTrayData.carrierMain[0],
                    moveContext.newTrayData.carrierMain[0],
                    moveContext.oldTraySerials,
                    clusterSession
                ).then(function () {
                    return moveContext;
                });
            })
            .then(function (moveContext) {
                me.setProgress(1, 'Move completed successfully.');
                Ext.Msg.alert(
                    'Success',
                    'Moved ' + moveContext.oldTraySerialCount + ' serial number(s). ' +
                    'Carrier moved to "' + Ext.String.htmlEncode(newTrayNumber) + '".',
                    function () {
                        me.resetTrayInputsAndFocusOld({
                            suppressActionCarryover: true
                        });
                    }
                );
            })
            .catch(function (error) {
                var message,
                    userError;

                if (error && error.isUserCancelled) {
                    me.setProgress(0, 'Move cancelled.');
                    me.resetTrayInputsAndFocusOld();
                    return;
                }

                message = (error && error.message)
                    ? error.message
                    : 'Unexpected error while validating carriers.';
                userError = new Error(message);
                me.setProgress(0, 'Move failed.');

                Vvs.itac.imsapi.utils.Msg.createErrorDialog(userError, {
                    title: 'Carrier Move Error',
                    userCls: 'vvs-itac-tray-move-error-dialog',
                    layout: {
                        type: 'vbox',
                        pack: 'start',
                        align: 'stretch'
                    },
                    buttons: {
                        ok: {
                            text: 'OK',
                            handler: function (btn) {
                                me.resetTrayInputsAndFocusOld({
                                    suppressActionCarryover: true
                                });
                                btn.up('dialog').destroy();
                            }
                        }
                    }
                }).show();
            })
            .then(function () {
                vm.set('isMoving', false);
            });
    },

    fetchTrayData: function (stationNumber, trayNumber, clusterSession, trayLabel) {
        var loadTrayApi = Ext.create('Vvs.itac.imsapi.model.EquGetCarrierAssignedApi', {
            stationNumber: stationNumber,
            carrierGetFilters: [
                { key: 'EQUIPMENT_NUMBER', value: trayNumber },
                { key: 'MAX_ROWS', value: '1' }
            ],
            carrierMainResultKeys: [
                'EQUIPMENT_NUMBER', 'EQUIPMENT_STATE', 'EQUIPMENT_TYPE', 'PART_NUMBER', 'EQUIPMENT_INDEX', 'INDEX'
            ],
            carrierSerialNoAssignedResultKeys: [
                'SERIAL_NUMBER', 'SERIAL_NUMBER_POS'
            ]
        });

        loadTrayApi.setClusterSession(clusterSession);

        return loadTrayApi.execute()
            .then(function () {
                if (loadTrayApi.hasError()) {
                    return loadTrayApi.throwErrorWithMessage();
                }

                // Special case: return_value 1 means "carrier is empty" (warning, not error).
                if (loadTrayApi.hasWarning() && !loadTrayApi.hasCode(1)) {
                    return loadTrayApi.throwErrorWithMessage();
                }

                return {
                    isEmpty: loadTrayApi.hasCode(1),
                    carrierMain: loadTrayApi.getCarrierMainResult(),
                    serialAssignments: loadTrayApi.getCarrierSerialNoAssigned()
                };
            })
            .catch(function (error) {
                var message = (error && error.message) ? error.message : 'Unknown error';
                throw new Error(
                    'Failed to load ' + Ext.String.htmlEncode(trayLabel) + ' carrier "' +
                    Ext.String.htmlEncode(trayNumber) + '": ' + message
                );
            });
    },

    confirmEmptyNewTray: function (newTrayNumber, serialCount) {
        return new Promise(function (resolve, reject) {
            Ext.Msg.confirm(
                'Destination Carrier Not Empty',
                'New carrier "' + Ext.String.htmlEncode(newTrayNumber) + '" contains ' +
                serialCount + ' serial number(s). Do you want to empty it?',
                function (choice) {
                    if (choice === 'yes') {
                        resolve();
                        return;
                    }

                    reject({
                        isUserCancelled: true
                    });
                }
            );
        });
    },

    emptyTray: function (stationNumber, trayMain, serialAssignments, clusterSession) {
        return this.removeSerialsFromTray(
            stationNumber,
            trayMain,
            serialAssignments,
            clusterSession,
            'destination'
        );
    },

    removeSerialsFromTray: function (stationNumber, trayMain, serialAssignments, clusterSession, trayLabel) {
        var equipmentNumber = trayMain.EQUIPMENT_NUMBER,
            equipmentIndex = trayMain.EQUIPMENT_INDEX || trayMain.INDEX || '-1',
            removeValues = serialAssignments.reduce(function (acc, assignment) {
                var serialNumber = assignment.SERIAL_NUMBER || '',
                    serialNumberPos = assignment.SERIAL_NUMBER_POS || '-1';

                return acc.concat([0, serialNumber, serialNumberPos]);
            }, []),
            removeApi = Ext.create('Vvs.itac.imsapi.model.EquRemoveSerialNumberFromCarrierApi', {
                stationNumber: stationNumber,
                equipmentNumber: equipmentNumber,
                equipmentIndex: String(equipmentIndex),
                removeSerialNumberFromCarrierKeys: [
                    'ERROR_CODE',
                    'SERIAL_NUMBER',
                    'SERIAL_NUMBER_POS'
                ],
                removeSerialNumberFromCarrierValues: removeValues
            });

        removeApi.setClusterSession(clusterSession);

        return removeApi.execute()
            .then(function () {
                var notProcessedSerials;

                if (removeApi.hasError()) {
                    return removeApi.throwErrorWithMessage();
                }

                notProcessedSerials = removeApi.getNotProcessedSerialNumbers() || [];
                notProcessedSerials = notProcessedSerials.filter(function (item) {
                    return Number(item.ERROR_CODE) !== 0;
                });

                if (notProcessedSerials.length) {
                    return removeApi.throwErrorWithMessages(notProcessedSerials);
                }

                return true;
            })
            .catch(function (error) {
                var message = (error && error.message) ? error.message : 'Unknown error';
                throw new Error('Failed to remove serials from ' + trayLabel + ' carrier: ' + message);
            });
    },

    assignSerialsToTray: function (stationNumber, trayMain, serialAssignments, clusterSession) {
        var equipmentNumber = trayMain.EQUIPMENT_NUMBER,
            equipmentIndex = trayMain.EQUIPMENT_INDEX || trayMain.INDEX || '-1',
            assignValues = serialAssignments.reduce(function (acc, assignment) {
                var serialNumber = assignment.SERIAL_NUMBER || '',
                    serialNumberPos = assignment.SERIAL_NUMBER_POS || '-1';

                return acc.concat([0, serialNumber, serialNumberPos]);
            }, []),
            assignApi = Ext.create('Vvs.itac.imsapi.model.EquAssignSerialNumberToCarrierApi', {
                stationNumber: stationNumber,
                equipmentNumber: equipmentNumber,
                equipmentIndex: String(equipmentIndex),
                assignSerialNumberToCarrierKeys: [
                    'ERROR_CODE',
                    'SERIAL_NUMBER',
                    'SERIAL_NUMBER_POS'
                ],
                assignSerialNumberToCarrierValues: assignValues
            });

        assignApi.setClusterSession(clusterSession);

        return assignApi.execute()
            .then(function () {
                var serialsWithError;

                if (assignApi.hasError()) {
                    return assignApi.throwErrorWithMessage();
                }

                serialsWithError = assignApi.getSerialsWithError() || [];
                serialsWithError = serialsWithError.filter(function (item) {
                    return Number(item.ERROR_CODE) !== 0;
                });

                if (serialsWithError.length) {
                    return assignApi.throwErrorWithMessages(serialsWithError);
                }

                return true;
            })
            .catch(function (error) {
                var message = (error && error.message) ? error.message : 'Unknown error';
                throw new Error('Failed to assign serials to destination carrier: ' + message);
            });
    },

    moveTraySerials: function (stationNumber, oldTrayMain, newTrayMain, serialAssignments, clusterSession) {
        var me = this;

        me.setProgress(0.82, 'Removing serials from old carrier...');
        return me.removeSerialsFromTray(
            stationNumber,
            oldTrayMain,
            serialAssignments,
            clusterSession,
            'source'
        ).then(function () {
            me.setProgress(0.90, 'Assigning serials to new carrier...');
            return me.assignSerialsToTray(
                stationNumber,
                newTrayMain,
                serialAssignments,
                clusterSession
            );
        }).catch(function (error) {
            var message = (error && error.message) ? error.message : 'Unknown error';
            throw new Error('Failed to move carrier serials: ' + message);
        });
    },

    setProgress: function (value, text) {
        var vm = this.getViewModel();

        vm.set('progressValue', value);
        vm.set('progressText', text);
    },

    resetTrayInputsAndFocusOld: function (options) {
        options = options || {};
        this.clearTrayInputs();
        this.focusOldTrayField(
            options.suppressActionCarryover ? 120 : 10,
            options.suppressActionCarryover ? 350 : 0
        );
    },

    clearTrayInputs: function () {
        var vm = this.getViewModel();

        vm.set('oldTrayNumber', '');
        vm.set('newTrayNumber', '');
        vm.set('oldTraySerialLockStates', []);
        vm.set('newTraySerialLockStates', []);
        vm.set('progressValue', 0);
        vm.set('progressText', 'Ready.');
    },

    focusOldTrayField: function (delayMs, suppressOldActionMs) {
        var oldTrayNumberField = this.lookup('oldTrayNumberField');

        delayMs = Ext.isNumber(delayMs) ? delayMs : 10;
        suppressOldActionMs = Ext.isNumber(suppressOldActionMs) ? suppressOldActionMs : 0;

        if (suppressOldActionMs > 0) {
            this.suppressOldCarrierActionUntil = Date.now() + suppressOldActionMs;
        }

        Ext.defer(function () {
            if (oldTrayNumberField) {
                oldTrayNumberField.focus();
            }
        }, delayMs);
    },

    fetchSerialLockStates: function (stationNumber, serialAssignments, clusterSession, options) {
        var me = this,
            total = serialAssignments.length,
            completed = 0,
            onProgress = options && options.onProgress;

        if (onProgress) {
            onProgress(0, total);
        }

        return me.mapLimit(serialAssignments, 5, function (serialAssignment) {
            var serialNumber = (serialAssignment.SERIAL_NUMBER || '').trim(),
                serialNumberPos = (serialAssignment.SERIAL_NUMBER_POS || '-1').toString(),
                serialInfoApi;

            if (!serialNumber) {
                throw new Error('Old carrier contains an invalid serial number entry.');
            }

            serialInfoApi = Ext.create('Vvs.itac.imsapi.model.TrGetSerialNumberInfoApi', {
                stationNumber: stationNumber,
                serialNumber: serialNumber,
                serialNumberPos: serialNumberPos,
                serialNumberResultKeys: [
                    'SERIAL_NUMBER',
                    'SERIAL_NUMBER_POS',
                    'LOCK_STATE'
                ]
            });

            serialInfoApi.setClusterSession(clusterSession);

            return serialInfoApi.execute()
                .then(function () {
                    var serialInfo;

                    if (serialInfoApi.hasError()) {
                        return serialInfoApi.throwErrorWithMessage();
                    }

                    serialInfo = serialInfoApi.getSerialNumberResultValues();
                    return {
                        serialNumber: serialInfo.SERIAL_NUMBER || serialNumber,
                        serialNumberPos: serialInfo.SERIAL_NUMBER_POS || serialNumberPos,
                        lockState: serialInfo.LOCK_STATE
                    };
                })
                .catch(function (error) {
                    var message = (error && error.message) ? error.message : 'Unknown error';
                    throw new Error(
                        'Failed to load lock state for old carrier serial "' +
                        Ext.String.htmlEncode(serialNumber) + '": ' + message
                    );
                });
        }, function () {
            completed += 1;
            if (onProgress) {
                onProgress(completed, total);
            }
        });
    },

    mapLimit: function (items, limit, fn, onItemDone) {
        var size = items.length,
            cap = Math.max(1, limit | 0),
            results = new Array(size),
            nextIndex = 0,
            active = 0,
            finished = 0,
            stopped = false;

        if (!size) {
            return Promise.resolve([]);
        }

        return new Promise(function (resolve, reject) {
            function schedule() {
                while (!stopped && active < cap && nextIndex < size) {
                    (function (index) {
                        active += 1;
                        Promise.resolve(fn(items[index], index))
                            .then(function (value) {
                                if (stopped) {
                                    return;
                                }

                                results[index] = value;
                                active -= 1;
                                finished += 1;

                                if (onItemDone) {
                                    onItemDone(index, null);
                                }

                                if (finished === size) {
                                    resolve(results);
                                    return;
                                }

                                schedule();
                            })
                            .catch(function (error) {
                                if (stopped) {
                                    return;
                                }

                                if (onItemDone) {
                                    onItemDone(index, error);
                                }

                                stopped = true;
                                reject(error);
                            });
                    })(nextIndex);
                    nextIndex += 1;
                }
            }

            schedule();
        });
    }
});
