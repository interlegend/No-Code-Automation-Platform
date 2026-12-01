
console.log("Final Form content script loaded!");

// STEP 1: Listen for incoming extension messages.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    // STEP 2: Check which operation was requested.

    if (message.action === "GET_PAGE_TITLE") {

        // STEP 3: Read the current webpage title.

        const pageTitle = document.title;

        // STEP 4: Send the result back.

        sendResponse({
            title: pageTitle
        });
    }

});
