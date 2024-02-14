// ==UserScript==
// @name         Change Background Color for voz
// @namespace    http://tampermonkey.net/
// @version      0.4
// @description  Change background color of voz.vn
// @author       altsun
// @match        https://*voz.vn/*
// @grant        none
// ==/UserScript==

window.addEventListener('load', () => {
    'use strict';
    const changeBackgroundColor = () => {
        document.querySelector('.p-pageWrapper').style.backgroundColor = '#23252C';
    };

    changeBackgroundColor();
});
