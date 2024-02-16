// ==UserScript==
// @name         Change Background Color for voz
// @namespace    http://tampermonkey.net/
// @version      0.5
// @description  Change background color of voz.vn
// @author       altsun
// @match        https://*voz.vn/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

document.addEventListener('DOMContentLoaded', () => {
    'use strict';
    const changeBackgroundColor = () => {
        document.querySelector('.p-pageWrapper').style.backgroundColor = '#23252C';
    };

    changeBackgroundColor();
});
