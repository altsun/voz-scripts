// ==UserScript==
// @name         Change Background Color for voz
// @namespace    http://tampermonkey.net/
// @version      0.2
// @description  Change background color of voz.vn
// @author       altsun
// @match        https://*voz.vn/*
// @grant        none
// ==/UserScript==

document.addEventListener('DOMContentLoaded', () => {
    'use strict';
    changeBackgroundColor();
})

const changeBackgroundColor = () => {
    'use strict';
    document.body.style.backgroundColor = 'white';
};
