// ==UserScript==
// @name         Change Background Color for voz
// @namespace    http://tampermonkey.net/
// @version      0.2
// @description  Change background color of voz.vn
// @author       altsun
// @match        https://www.voz.vn/*
// @require      https://raw.githubusercontent.com/altsun/voz-scripts/main/changeBackgroundColor.js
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
