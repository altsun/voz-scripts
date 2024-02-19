// ==UserScript==
// @name         Show Users Info for voz
// @namespace    http://tampermonkey.net/
// @version      0.6.11
// @description  Show information of users on voz.vn
// @author       altsun
// @match        https://*voz.vn/t/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-start
// ==/UserScript==

const IS_CACHE_ENABLED = true;
const REACTION_SCORE_CACHE_TTL = 86400000; // 1 day in milliseconds

let reactionScoreCache;
if (IS_CACHE_ENABLED) {
    const dataVersion = 1;
    console.log(`Data version: ${dataVersion}`);
    const currentDataVersion = GM_getValue("dataVersion", 0);
    console.log(`Current data version: ${currentDataVersion}`);
    
    if (currentDataVersion < dataVersion) {
        console.log(`Data version ${dataVersion} is newer than current data version ${currentDataVersion}. Resetting cached reaction scores.`);
        reactionScoreCache = new Map();
        GM_setValue("dataVersion", dataVersion);
        console.log(`Current data version set to ${dataVersion}.`);
    } else {
        reactionScoreCache = new Map(Object.entries(GM_getValue("cachedReactionScores", {})));
    }
}

document.addEventListener('DOMContentLoaded', async function() {
    'use strict';

    /**
     * Process the reaction score for a given user.
     *
     * @param {number} postNumber - The post number for whom the reaction score is being processed.
     * @param {string} userId - The user ID for whom the reaction score is being processed.
     * @param {Element} messageUserDetailsElement - The user element for whom the reaction score is being processed.
     * @return {Promise<void>} 
     */
    async function processReactionScore(postNumber, userId, messageUserDetailsElement) {
        console.log(`Processing reaction score, post=${postNumber}, user=${userId}.`);

        if (IS_CACHE_ENABLED && reactionScoreCache.has(userId)) {
            const cachedData = reactionScoreCache.get(userId);
            if (!isValidCachedData(cachedData)) {
                console.log(`Cached reaction score is invalid or expired, removing from cache, post=${postNumber}, user=${userId}.`);
                reactionScoreCache.delete(userId);
            } else {
                console.log(`Using cached reaction score, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
                showReactionScore(postNumber, userId, cachedData.score, messageUserDetailsElement);
                return;
            }
        }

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

    /**
     * Asynchronously fetches the reaction score for a given user.
     *
     * @param {string} userId - The ID of the user to fetch the reaction score for.
     * @return {Promise<string>} A promise that resolves with the reaction score of the user.
     */
    async function fetchReactionScore(userId) {
        console.log(`Fetching reaction score for user ${userId}.`);

        const token = document.getElementsByName("_xfToken")[0].value;
        const username = document.querySelector(".message-userDetails a.username[data-user-id='" + userId + "']").innerText;
        const requestUri = document.location.pathname;
        const queryUrl = `https://voz.vn/u/${username}.${userId}/?tooltip=true&_xfRequestUri=${requestUri}&_xfWithData=1&_xfToken=${token}&_xfResponseType=json`;
    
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
    
                console.log(`Reaction score for user ${userId} fetched successfully.`);
                const matches = JSON.parse(httpRequest.responseText).html.content.match(/<dt>Reaction score<\/dt>\n\t\t<dd>\n\t\t\t(.*?)\n\t\t<\/dd>/);
                const reactionScore = matches[1];
                resolve(reactionScore);
            }
        });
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
     * Checks if the cached data is valid.
     *
     * @param {object} cachedData - the cached data to be validated
     * @return {boolean} true if the cached data is valid, false otherwise
     */
    function isValidCachedData(cachedData) {
        return cachedData &&
            cachedData.hasOwnProperty("score") &&
            cachedData.expiredAt &&
            cachedData.expiredAt >= Date.now();
    }

    if (IS_CACHE_ENABLED) {
        window.addEventListener("beforeunload", function() {
            const validatedCachedReactionScores = new Map();
            for (const [userId, cachedData] of reactionScoreCache) {
                if (isValidCachedData(cachedData)) {
                    validatedCachedReactionScores.set(userId, cachedData);
                } else {
                    console.log(`Cached reaction score for user ${userId} is invalid or expired. Removing from cache.`);
                }
            }
            const cachedReactionScoresObject = Object.fromEntries(validatedCachedReactionScores);
            GM_setValue("cachedReactionScores", cachedReactionScoresObject);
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
                await processReactionScore(postNumber, userId, messageUserDetailsElement);
            } catch (error) {
                console.error(`Error processing reaction score, post=${postNumber}, user=${userId}:`, error);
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
    style.innerHTML = '@media (max-width: 751px) { .message-userTitle.reaction-score:before {content: ". "} }'
                    + '@media (min-width: 752px) { .message-userTitle.reaction-score + br {display: none;}  }';
    document.head.appendChild(style);
});
