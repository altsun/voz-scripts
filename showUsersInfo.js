// ==UserScript==
// @name         Show Users Info for voz
// @namespace    http://tampermonkey.net/
// @version      0.6.4
// @description  Show information of users on voz.vn
// @author       altsun
// @match        https://*voz.vn/t/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-start
// ==/UserScript==

const IS_CACHE_ENABLED = true;
const REACTION_SCORE_CACHE_TTL = 86400000; // 1 day in milliseconds

let cachedReactionScores;
if (IS_CACHE_ENABLED) {
    const dataVersion = 1;
    console.log(`Data version: ${dataVersion}`);
    const currentDataVersion = GM_getValue("dataVersion", 0);
    console.log(`Current data version: ${currentDataVersion}`);
    
    if (currentDataVersion < dataVersion) {
        console.log(`Data version ${dataVersion} is newer than current data version ${currentDataVersion}. Resetting cached reaction scores.`);
        cachedReactionScores = new Map();
        GM_setValue("dataVersion", dataVersion);
        console.log(`Current data version set to ${dataVersion}.`);
    } else {
        cachedReactionScores = new Map(Object.entries(GM_getValue("cachedReactionScores", {})));
    }
}

const shownUserIds = new Set(); // Set of user IDs that have already been shown

document.addEventListener('DOMContentLoaded', async function() {
    'use strict';

    /**
     * Function to asynchronously get and show the reaction score for a user.
     *
     * @param {type} userId - The ID of the user for whom to get and show the reaction score
     * @return {type} undefined - No explicit return value, but may show the reaction score or handle errors
     */
    async function getAndShowReactionScore(userId) {
        console.log(`Getting reaction score for user ${userId}.`);

        if (shownUserIds.has(userId)) {
            console.log(`Reaction score for user ${userId} already displayed. Skipping.`);
            return;
        }

        if (IS_CACHE_ENABLED && cachedReactionScores.has(userId)) {
            const cachedData = cachedReactionScores.get(userId);
            if (!isValidCachedData(cachedData)) {
                console.log(`Cached reaction score for user ${userId} is invalid or expired. Removing from cache.`);
                cachedReactionScores.delete(userId);
            } else {
                console.log(`Using cached reaction score for user ${userId}.`);
                console.log(`Cached reaction score for user ${userId}: ${JSON.stringify(cachedData)}.`);
                showReactionScore(userId, cachedReactionScores.get(userId).score);
                return;
            }
        }

        try {
            const reactionScore = await fetchReactionScore(userId);
            console.log(`Reaction score for user ${userId}: ${reactionScore}`);
            if (IS_CACHE_ENABLED) {
                cachedReactionScores.set(userId, {
                    score: reactionScore,
                    expiredAt: Date.now() + REACTION_SCORE_CACHE_TTL
                });
                console.log(`Cached reaction score for user ${userId}: ${JSON.stringify(cachedReactionScores.get(userId))}.`);
            }
            showReactionScore(userId, reactionScore);
        } catch (error) {
            console.error(error.message);
        }
    }

    /**
     * Fetches the reaction score for a user.
     *
     * @param {string} userId - The ID of the user
     * @return {Promise<string>} The reaction score of the user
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
     * Function to show the reaction score for a specific user.
     *
     * @param {string} userId - The ID of the user to show the reaction score for.
     * @return {void} This function does not return a value.
     */
    function showReactionScore(userId, reactionScore) {
        const userElements = document.querySelectorAll(".message-userDetails a.username[data-user-id='" + userId + "']");
        const scoreElement = `<h5 class="message-userTitle reaction-score" dir="auto" itemprop="reaction-score">Score: ${reactionScore}</h5>`;
        
        userElements.forEach(userElement => {
            const messageUserDetailsElement = userElement.parentElement.parentElement;
            messageUserDetailsElement.insertAdjacentHTML('beforeend', scoreElement);
        });
        console.log(`Reaction score for user ${userId} displayed successfully.`);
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
            for (const [userId, cachedData] of cachedReactionScores) {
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
        const observedStartTime = performance.now();
        const promises = [];
        for (const entry of entries) {
            // Ignore if entry is not intersecting
            if (!entry.isIntersecting) {
                continue;
            }

            const userId = entry.target.getAttribute("data-user-id");
            console.log(`Observing user with ID ${userId}.`);
            if (shownUserIds.has(userId)) {
                console.log(`User with ID ${userId} already observed. Unobserving.`);
                observer.unobserve(entry.target);
            } else {
                const startTime = performance.now();
                const promise = getAndShowReactionScore(userId).then(() => {
                    shownUserIds.add(userId);
                    const endTime = performance.now();
                    const elapsedTime = endTime - startTime;
                    console.log(`Time taken for user ${userId}: ${elapsedTime.toFixed(2)} ms.`);
                }).catch(error => {
                    console.error(error.message);
                })
                promises.push(promise);
            }
        }
        await Promise.all(promises);
        const observedEndTime = performance.now();
        const observedElapsedTime = observedEndTime - observedStartTime;
        totalObservedElapsedTime += observedElapsedTime;
        console.log(`Total observed time until now: ${totalObservedElapsedTime.toFixed(2)} ms.`);
    }
    
    const observer = new IntersectionObserver(observeUsers);

    const userElements = document.querySelectorAll(".message-userDetails a.username");
    userElements.forEach(element => {
        observer.observe(element);
    });
});
