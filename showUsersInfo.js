// ==UserScript==
// @name         Show Users Info for voz
// @namespace    http://tampermonkey.net/
// @version      0.9.2
// @description  Show information of users on voz.vn
// @author       nguyenduhn
// @match        https://*voz.vn/t/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-start
// ==/UserScript==

const IS_CACHE_ENABLED = true;
const MESSAGES_CACHE_TTL = 3600000; // 1 hour in milliseconds
const REACTION_SCORE_CACHE_TTL = 3600000; // 1 hour in milliseconds

let joinDateCache;
let messagesCache;
let reactionScoreCache;

if (IS_CACHE_ENABLED) {
    const dataVersion = 1;
    console.log(`Data version: ${dataVersion}`);
    const currentDataVersion = GM_getValue("dataVersion", 0);
    console.log(`Current data version: ${currentDataVersion}`);
    
    if (currentDataVersion < dataVersion) {
        console.log(`Data version ${dataVersion} is newer than current data version ${currentDataVersion}. Resetting cached reaction scores.`);
        joinDateCache = new Map();
        messagesCache = new Map();
        reactionScoreCache = new Map();
        GM_setValue("dataVersion", dataVersion);
        console.log(`Current data version set to ${dataVersion}.`);
    } else {
        joinDateCache = new Map(Object.entries(GM_getValue("joinDateCache", {})));
        messagesCache = new Map(Object.entries(GM_getValue("messagesCache", {})));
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

        const isJoinDateCacheUsed = checkJoinDateCacheUsed(postNumber, userId);
        const isMessagesCacheUsed = checkMessagesCacheUsed(postNumber, userId);
        const isReactionScoreCacheUsed = checkReactionScoreCacheUsed(postNumber, userId);
        let userInfoContent;
        if (!isJoinDateCacheUsed || !isMessagesCacheUsed || !isReactionScoreCacheUsed) {
            try {
                userInfoContent = await fetchUserInfoContent(postNumber, userId, messageUserDetailsElement);
            } catch (error) {
                console.error(error);
            }
        }

        // Process join date
        let joinDate;
        if (isJoinDateCacheUsed) {
            joinDate = joinDateCache.get(userId);
        } else {
            joinDate = getJoinDate(postNumber, userId, userInfoContent);
            console.log(`joinDate=${joinDate}, post=${postNumber}, user=${userId}.`);
            if (IS_CACHE_ENABLED) {
                joinDateCache.set(userId, joinDate);
                console.log(`Join date saved to cache, post=${postNumber}, user=${userId}, cachedData=${joinDate}.`);
            }
        }
        showJoinDate(postNumber, userId, joinDate, messageUserDetailsElement);

        // Process messages
        let messages;
        if (isMessagesCacheUsed) {
            messages = messagesCache.get(userId).messages;
        } else {
            messages = getMessages(postNumber, userId, userInfoContent);
            console.log(`messages=${messages}, post=${postNumber}, user=${userId}.`);
            if (IS_CACHE_ENABLED) {
                const cachedData = {
                    messages,
                    expiredAt: Date.now() + MESSAGES_CACHE_TTL
                }
                messagesCache.set(userId, cachedData);
                console.log(`Messages saved to cache, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
            }
        }
        showMessages(postNumber, userId, messages, messageUserDetailsElement);

        // Process reaction score
        let reactionScore;
        if (isReactionScoreCacheUsed) {
            reactionScore = reactionScoreCache.get(userId).score;
        } else {
            reactionScore = getReactionScore(postNumber, userId, userInfoContent);
            console.log(`reactionScore=${reactionScore}, post=${postNumber}, user=${userId}.`);
            if (IS_CACHE_ENABLED) {
                const cachedData = {
                    score: reactionScore,
                    expiredAt: Date.now() + REACTION_SCORE_CACHE_TTL
                }
                reactionScoreCache.set(userId, cachedData);
                console.log(`Reaction score saved to cache, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
            }
        }
        showReactionScore(postNumber, userId, reactionScore, messageUserDetailsElement);
    }


    /**
     * Fetches user information.
     *
     * @param {number} postNumber - The post number to fetch user information for
     * @param {string} userId - The ID of the user to fetch information for
     * @param {Element} messageUserDetailsElement - The user element
     * @return {Promise} The user information
     */
    async function fetchUserInfoContent(postNumber, userId, messageUserDetailsElement) {
        console.log(`Fetching user info, post=${postNumber}, user=${userId}.`);

        const usernameDotUserId = messageUserDetailsElement.querySelector("a.username[data-user-id='" + userId + "']").getAttribute("href"); // "/u/username.userId/"

        const queryUrl = `https://voz.vn${usernameDotUserId}?tooltip=true&_xfRequestUri=${REQUEST_URI}&_xfWithData=1&_xfToken=${TOKEN}&_xfResponseType=json`;

        const httpRequest = new XMLHttpRequest();
        httpRequest.open("GET", queryUrl);
        httpRequest.send();

        return new Promise((resolve, reject) => {
            httpRequest.onreadystatechange = function() {
                if (httpRequest.readyState !== XMLHttpRequest.DONE) {
                    return;
                }

                if (httpRequest.status !== 200) {
                    reject(new Error(`Failed to fetch user info, post=${postNumber}, user=${userId}.`));
                    return;
                }
    
                console.log(`User info fetched successfully, post=${postNumber}, user=${userId}.`);
                resolve(JSON.parse(httpRequest.responseText).html.content);
            }
        });
    }


    /**
     * Get the join date for a given user.
     *
     * @param {number} postNumber - The post number to fetch the join date for.
     * @param {string} userId - The ID of the user to fetch the join date for.
     * @return {Promise<string>} A promise that resolves with the join date of the user.
     */
    function getJoinDate(postNumber, userId, userInfoContent) {
        console.log(`Getting join date, post=${postNumber}, user=${userId}.`);
        const matches = RegExp(/data-date="(.*?)"/).exec(userInfoContent);
        return new Date(matches[1]).toLocaleDateString("vi-VN");
    }


    /**
     * Get the messages for a given user.
     *
     * @param {string} postNumber - The post number to fetch the messages for.
     * @param {string} userId - The ID of the user to fetch the messages for.
     * @param {string} userInfoContent - The content of the user's information.
     * @return {Promise<string>} A promise that resolves with the messages of the user.
     */
    function getMessages(postNumber, userId, userInfoContent) {
        console.log(`Getting messages, post=${postNumber}, user=${userId}.`);
        const matches = RegExp(/<dt>Messages<\/dt>\n\t\t<dd>\n\t\t\t<a.*?>\n\t\t\t\t(.*?)\n\t\t\t<\/a>\n\t\t<\/dd>/).exec(userInfoContent);
        return matches[1];
    }


    /**
     * Get the reaction score for a given user.
     *
     * @param {string} postNumber - The post number to fetch the reaction score for.
     * @param {string} userId - The ID of the user to fetch the reaction score for.
     * @param {string} userInfoContent - The content of the user's information.
     * @return {Promise<string>} A promise that resolves with the reaction score of the user.
     */
    function getReactionScore(postNumber, userId, userInfoContent) {
        console.log(`Getting reaction score, post=${postNumber}, user=${userId}.`);
        const matches = RegExp(/<dt>Reaction score<\/dt>\n\t\t<dd>\n\t\t\t(.*?)\n\t\t<\/dd>/).exec(userInfoContent);
        return matches[1];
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
     * @param {number} messages - the reaction score to display
     * @param {Element} messageUserDetailsElement - the user element
     * @return {void} 
     */
    function showMessages(postNumber, userId, messages, messageUserDetailsElement) {
        const messagesElement = `<h5 class="message-userTitle messages" dir="auto" itemprop="messages">Messages: ${messages}</h5>`;
        messageUserDetailsElement.lastElementChild.insertAdjacentHTML('afterend', messagesElement);
        console.log(`Messages displayed, post=${postNumber}, user=${userId}.`);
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
     * @param {string} property - the property of the cached data besides `expiredAt`
     * @return {boolean} true if the cached data is valid, false otherwise
     */
    function isValidCachedData(cachedData, property) {
        return cachedData &&
            cachedData.hasOwnProperty(property) &&
            cachedData.expiredAt &&
            cachedData.expiredAt >= Date.now();
    }


    /**
     * Checks if a given date string is valid.
     *
     * @param {string} dateString - The date string to validate.
     * @return {boolean} Returns true if the date string is valid, false otherwise.
     */
    function isValidDateString(dateString) {
        const parts = dateString.split("/");
        const day = parseInt(parts[0]);
        const month = parseInt(parts[1]) - 1; // Subtract 1 because months are zero-based in JavaScript Date objects
        const year = parseInt(parts[2]);
        const date = new Date(year, month, day);
        return (date != "Invalid Date") && !isNaN(date);
    }

    function checkJoinDateCacheUsed(postNumber, userId) {
        if (IS_CACHE_ENABLED && joinDateCache.has(userId)) {
            const joinDate = joinDateCache.get(userId);
            if (isValidDateString(joinDate)) {
                console.log(`Using cached join date, post=${postNumber}, user=${userId}, cachedData=${joinDate}.`);
                return true;
            }
            console.log(`Cached joinDate is invalid, removing from cache, post=${postNumber}, user=${userId}.`);
            return false;
        }
        return false;
    }

    function checkMessagesCacheUsed(postNumber, userId) {
        if (IS_CACHE_ENABLED && messagesCache.has(userId)) {
            const cachedData = messagesCache.get(userId);
            if (isValidCachedData(cachedData, "messages")) {
                console.log(`Using cached messages, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
                return true;
            } else {
                console.log(`Cached messages is invalid or expired, removing from cache, post=${postNumber}, user=${userId}.`);
                messagesCache.delete(userId);
            }
        }
        return false;
    }

    function checkReactionScoreCacheUsed(postNumber, userId) {
        if (IS_CACHE_ENABLED && reactionScoreCache.has(userId)) {
            const cachedData = reactionScoreCache.get(userId);
            if (isValidCachedData(cachedData, "score")) {
                console.log(`Using cached reaction score, post=${postNumber}, user=${userId}, cachedData=${JSON.stringify(cachedData)}.`);
                return true;
            } else {
                console.log(`Cached reaction score is invalid or expired, removing from cache, post=${postNumber}, user=${userId}.`);
                reactionScoreCache.delete(userId);
            }
        }
        return false;
    }

    if (IS_CACHE_ENABLED) {
        window.addEventListener("beforeunload", function() {
            // Save the join date cache
            saveCache("joinDateCache", joinDateCache);

            // Save the messages cache
            const validatedMessagesCache = new Map();
            for (const [userId, cachedData] of messagesCache) {
                if (isValidCachedData(cachedData, "messages")) {
                    validatedMessagesCache.set(userId, cachedData);
                } else {
                    console.log(`Cached messages for user ${userId} is invalid or expired. Removing from cache.`);
                }
            }
            saveCache("messagesCache", validatedMessagesCache);

            // Save the reaction score cache
            const validatedReactionScoreCache = new Map();
            for (const [userId, cachedData] of reactionScoreCache) {
                if (isValidCachedData(cachedData, "score")) {
                    validatedReactionScoreCache.set(userId, cachedData);
                } else {
                    console.log(`Cached reaction score for user ${userId} is invalid or expired. Removing from cache.`);
                }
            }
            saveCache("reactionScoreCache", validatedReactionScoreCache);

            console.log(`Caches saved to storage.`);
        });
    }


    function saveCache(cacheName, map) {
        const object = Object.fromEntries(map);
        GM_setValue(cacheName, object);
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
            const postNumber = messageInnerElement.querySelector("ul.message-attribution-opposite--list").lastElementChild.innerText;
            const userId = messageUserDetailsElement.querySelector("a.username").getAttribute("data-user-id");
            console.log(`Observing entry, post=${postNumber}, user=${userId}.`);
            const startTime = performance.now();
            try {
                console.log(`Entry is being observed, unobserving, post=${postNumber}, user=${userId}.`);
                observer.unobserve(messageUserDetailsElement);
                await processUserInfo(postNumber, userId, messageUserDetailsElement);
            } catch (error) {
                console.error(`Error processing user info, post=${postNumber}, user=${userId}:`, error);
            }
            const endTime = performance.now();
            const elapsedTime = endTime - startTime;
            console.log(`Time taken: ${elapsedTime.toFixed(2)} ms, post=${postNumber}, user=${userId}.`);
            totalObservedElapsedTime += elapsedTime;
            console.log(`Total observed time until now: ${totalObservedElapsedTime.toFixed(2)} ms.`);
        }
    }
    
    const observer = new IntersectionObserver(observeUsers, { rootMargin: "100px" });

    const userElements = document.querySelectorAll(".message-userDetails");
    userElements.forEach(element => {
        observer.observe(element);
    });

    const style = document.createElement("style");
    style.innerHTML = '@media (max-width: 751px) { .message-userTitle.join-date:before {content: ". "} }'
                    + '@media (min-width: 752px) { .message-userTitle.join-date + br {display: none;}  }'
                    + '@media (max-width: 751px) { .message-userTitle.messages:before {content: ". "} }'
                    + '@media (min-width: 752px) { .message-userTitle.messages + br {display: none;}  }';
                    + '@media (max-width: 751px) { .message-userTitle.reaction-score:before {content: ". "} }'
                    + '@media (min-width: 752px) { .message-userTitle.reaction-score + br {display: none;}  }';
    document.head.appendChild(style);
});
