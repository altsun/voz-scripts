// ==UserScript==
// @name         Change Background Color for voz
// @namespace    http://tampermonkey.net/
// @version      0.1
// @description  Change background color of voz.vn
// @author       Your name
// @match        https://www.voz.vn/*
// @require      https://raw.githubusercontent.com/altsun/voz-scripts/main/changeBackgroundColor.js
// @grant        none
// ==/UserScript==

const changeBackgroundColor = () => {
    'use strict';
    document.body.style.backgroundColor = 'white';
};

changeBackgroundColor();
