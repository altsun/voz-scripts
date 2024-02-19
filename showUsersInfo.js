// ==UserScript==
// @name         Show Users Info for voz
// @namespace    http://tampermonkey.net/
// @version      0.7.0
// @description  Show information of users on voz.vn
// @author       altsun
// @match        https://*voz.vn/t/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-start
// ==/UserScript==

const IS_CACHE_ENABLED = true;
const REACTION_SCORE_CACHE_TTL = 86400000; // 1 day in milliseconds

let joinDateCache;
let reactionScoreCache;

if (IS_CACHE_ENABLED) {
    const dataVersion = 1;
    console.log(`Data version: ${dataVersion}`);
    const currentDataVersion = GM_getValue("dataVersion", 0);
    console.log(`Current data version: ${currentDataVersion}`);
    
    if (currentDataVersion < dataVersion) {
        console.log(`Data version ${dataVersion} is newer than current data version ${currentDataVersion}. Resetting cached reaction scores.`);
        joinDateCache = new Map();
        reactionScoreCache = new Map();
        GM_setValue("dataVersion", dataVersion);
        console.log(`Current data version set to ${dataVersion}.`);
    } else {
        joinDateCache = new Map(Object.entries(GM_getValue("joinDateCache", {})));
        reactionScoreCache = new Map(Object.entries(GM_getValue("reactionScoreCache", {})));
    }
}

document.addEventListener('DOMContentLoaded', async function() {
    'use strict';

    const TOKEN = document.getElementsByName("_xfToken")[0].value;
    const REQUEST_URI = document.location.pathname;

    /**
     * Process user information.
     *
     * @param {number} postNumber - The post number for whom the user information is being processed.
     * @param {string} userId - The user ID for whom the user information is being processed.
     * @param {Element} messageUserDetailsElement - The user element for whom the user information is being processed.
     * @return {Promise<void>} 
     */
    async function processUserInfo(postNumber, userId, messageUserDetailsElement) {
        console.log(`Processing user info, post=${postNumber}, user=${userId}.`);

        if (IS_CACHE_ENABLED && joinDateCache.has(userId)) {
            const joinDate = joinDateCache.get(userId);
            console.log(`Using cached join date, post=${postNumber}, user=${userId}, cachedData=${joinDate}.`);
            showJoinDate(postNumber, userId, joinDate, messageUserDetailsElement);
        } else {
            const joinDate = await fetchJoinDate(userId);
            console.log(`joinDate=${joinDate}, post=${postNumber}, user=${userId}.`);
            if (IS_CACHE_ENABLED) {
                joinDateCache.set(userId, joinDate);
                console.log(`Join date saved to cache, post=${postNumber}, user=${userId}, cachedData=${joinDate}.`);
            }
            showJoinDate(postNumber, userId, joinDate, messageUserDetailsElement);
        }

        let isReactionScoreCacheUsed = false;
        if (IS_CACHE_ENABLED && reactionScoreCache.has(userId)) {
            const cachedData = reactionScoreCache.get(userId);
            if (isValidReactionScoreCachedData(cachedData)) {
                isReactionScoreCacheUsed = true;
                console.log(`Using cached reaction score, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
                showReactionScore(postNumber, userId, cachedData.score, messageUserDetailsElement);
            } else {
                console.log(`Cached reaction score is invalid or expired, removing from cache, post=${postNumber}, user=${userId}.`);
                reactionScoreCache.delete(userId);
            }
        }
        if (!isReactionScoreCacheUsed) {
            try {
                const reactionScore = await fetchReactionScore(userId);
                console.log(`reactionScore=${reactionScore}, post=${postNumber}, user=${userId}.`);
                if (IS_CACHE_ENABLED) {
                    const cachedData = {
                        score: reactionScore,
                        expiredAt: Date.now() + REACTION_SCORE_CACHE_TTL
                    }
                    reactionScoreCache.set(userId, cachedData);
                    console.log(`Reaction score saved to cache, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
                }
                showReactionScore(postNumber, userId, reactionScore, messageUserDetailsElement);
            } catch (error) {
                console.error(error.message);
            }
        }
    }

    /**
     * Asynchronously fetches the join date for a given user.
     *
     * @param {string} userId - The ID of the user to fetch the join date for.
     * @return {Promise<string>} A promise that resolves with the join date of the user.
     */
    async function fetchJoinDate(userId) {
        console.log(`Fetching join date for user ${userId}.`);

        const username = document.querySelector(".message-userDetails a.username[data-user-id='" + userId + "']").innerText;
        const queryUrl = `https://voz.vn/u/${username}.${userId}/?tooltip=true&_xfRequestUri=${REQUEST_URI}&_xfWithData=1&_xfToken=${TOKEN}&_xfResponseType=json`;
    
        const httpRequest = new XMLHttpRequest();
        httpRequest.open("GET", queryUrl);
        httpRequest.send();

        return new Promise((resolve, reject) => {
            httpRequest.onreadystatechange = function() {
                if (httpRequest.readyState !== XMLHttpRequest.DONE) {
                    return;
                }

                if (httpRequest.status !== 200) {
                    reject(new Error(`Failed to fetch join date for user ${userId}.`));
                    return;
                }
    
                console.log(`Join date fetched successfully, user=${userId}.`);
                const matches = JSON.parse(httpRequest.responseText).html.content.match(/data-time=\"(.*?)\"/);
                const joinDate = new Date(Number(matches[1]) * 1000).toLocaleDateString("vi-VN");
                resolve(joinDate);
            }
        });
    }

    /**
     * Asynchronously fetches the reaction score for a given user.
     *
     * @param {string} userId - The ID of the user to fetch the reaction score for.
     * @return {Promise<string>} A promise that resolves with the reaction score of the user.
     */
    async function fetchReactionScore(userId) {
        console.log(`Fetching reaction score for user ${userId}.`);

        const username = document.querySelector(".message-userDetails a.username[data-user-id='" + userId + "']").innerText;
        const queryUrl = `https://voz.vn/u/${username}.${userId}/?tooltip=true&_xfRequestUri=${REQUEST_URI}&_xfWithData=1&_xfToken=${TOKEN}&_xfResponseType=json`;
    
        const httpRequest = new XMLHttpRequest();
        httpRequest.open("GET", queryUrl);
        httpRequest.send();

        return new Promise((resolve, reject) => {
            httpRequest.onreadystatechange = function() {
                if (httpRequest.readyState !== XMLHttpRequest.DONE) {
                    return;
                }

                if (httpRequest.status !== 200) {
                    reject(new Error(`Failed to fetch reaction score for user ${userId}.`));
                    return;
                }
    
                console.log(`Reaction score fetched successfully, user=${userId}.`);
                const matches = JSON.parse(httpRequest.responseText).html.content.match(/<dt>Reaction score<\/dt>\n\t\t<dd>\n\t\t\t(.*?)\n\t\t<\/dd>/);
                const reactionScore = matches[1];
                resolve(reactionScore);
            }
        });
    }

    /**
     * Function to display join date for a specific user.
     *
     * @param {number} postNumber - the post number
     * @param {string} userId - the id of the user
     * @param {number} joinDate - the join date to display
     * @param {Element} messageUserDetailsElement - the user element
     * @return {void} 
     */
    function showJoinDate(postNumber, userId, joinDate, messageUserDetailsElement) {
        const joinDateElement = `<h5 class="message-userTitle join-date" dir="auto" itemprop="join-date">Joined: ${joinDate}</h5>`;
        messageUserDetailsElement.lastElementChild.insertAdjacentHTML('afterend', joinDateElement);
        console.log(`Join date displayed, post=${postNumber}, user=${userId}.`);
    }

    /**
     * Function to display reaction score for a specific user.
     *
     * @param {number} postNumber - the post number
     * @param {string} userId - the id of the user
     * @param {number} reactionScore - the reaction score to display
     * @param {Element} messageUserDetailsElement - the user element
     * @return {void} 
     */
    function showReactionScore(postNumber, userId, reactionScore, messageUserDetailsElement) {
        const scoreElement = `<h5 class="message-userTitle reaction-score" dir="auto" itemprop="reaction-score">Score: ${reactionScore}</h5>`;
        messageUserDetailsElement.lastElementChild.insertAdjacentHTML('afterend', scoreElement);
        console.log(`Reaction score displayed, post=${postNumber}, user=${userId}.`);
    }

    /**
     * Checks if the reaction score cached data is valid.
     *
     * @param {object} cachedData - the cached data to be validated
     * @return {boolean} true if the cached data is valid, false otherwise
     */
    function isValidReactionScoreCachedData(cachedData) {
        return cachedData &&
            cachedData.hasOwnProperty("score") &&
            cachedData.expiredAt &&
            cachedData.expiredAt >= Date.now();
    }

    if (IS_CACHE_ENABLED) {
        window.addEventListener("beforeunload", function() {
            const validatedReactionScoreCache = new Map();
            for (const [userId, cachedData] of reactionScoreCache) {
                if (isValidReactionScoreCachedData(cachedData)) {
                    validatedReactionScoreCache.set(userId, cachedData);
                } else {
                    console.log(`Cached reaction score for user ${userId} is invalid or expired. Removing from cache.`);
                }
            }
            const reactionScoreCacheObject = Object.fromEntries(validatedReactionScoreCache);
            GM_setValue("reactionScoreCache", reactionScoreCacheObject);
            console.log(`Cached reaction scores saved to storage.`);
        });
    }

    let totalObservedElapsedTime = 0;

    /**
     * Observe users and perform actions based on their entries.
     *
     * @param {Array} entries - The list of entries to observe
     * @param {IntersectionObserver} observer - The observer to track user entries
     */
    async function observeUsers(entries, observer) {
        for (const entry of entries) {
            // Ignore if entry is not intersecting
            if (!entry.isIntersecting) {
                continue;
            }

            const messageUserDetailsElement = entry.target;
            const messageInnerElement = messageUserDetailsElement.parentElement.parentElement.parentElement;
            const postNumber = messageInnerElement.querySelector("ul.message-attribution-opposite--list :nth-child(3)").innerText;
            const userId = messageUserDetailsElement.querySelector("a.username").getAttribute("data-user-id");
            console.log(`Observing entry, post=${postNumber}, user=${userId}.`);
            const startTime = performance.now();
            try {
                console.log(`Entry is being observed, unobserving, post=${postNumber}, user=${userId}.`);
                observer.unobserve(messageUserDetailsElement);
                await processUserInfo(postNumber, userId, messageUserDetailsElement);
            } catch (error) {
                console.error(`Error processing user info, post=${postNumber}, user=${userId}:`, error);
                observer.observe(messageUserDetailsElement);
            }
            const endTime = performance.now();
            const elapsedTime = endTime - startTime;
            console.log(`Time taken: ${elapsedTime.toFixed(2)} ms, post=${postNumber}, user=${userId}.`);
            totalObservedElapsedTime += elapsedTime;
            console.log(`Total observed time until now: ${totalObservedElapsedTime.toFixed(2)} ms.`);
        }
    }
    
    const observer = new IntersectionObserver(observeUsers);

    const userElements = document.querySelectorAll(".message-userDetails");
    userElements.forEach(element => {
        observer.observe(element);
    });

    const style = document.createElement("style");
    style.innerHTML = '@media (max-width: 751px) { .message-userTitle.join-date:before {content: ". "} }'
                    + '@media (min-width: 752px) { .message-userTitle.join-date + br {display: none;}  }'
                    + '@media (max-width: 751px) { .message-userTitle.reaction-score:before {content: ". "} }'
                    + '@media (min-width: 752px) { .message-userTitle.reaction-score + br {display: none;}  }';
    document.head.appendChild(style);
});
