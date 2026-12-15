"use strict";

// Matches the stable order of the Portuguese daily contract rotation.
module.exports = Object.freeze([
  {
    title: "Even lanterns",
    text: "In the workshop, the lanterns are numbered 2, 4, 6. What number comes next?",
    options: ["7", "8", "10"],
    explanation: "The sequence increases by two: 2, 4, 6, 8.",
  },
  {
    title: "Envelopes at the pier",
    text: "There are three couriers, and each must carry exactly one envelope. How many envelopes are needed?",
    options: ["3", "2", "6"],
    explanation:
      "One envelope for each of three couriers requires three envelopes.",
  },
  {
    title: "Fog train",
    text: "A train leaves at 09:20 UTC and travels for 15 minutes. When does it arrive?",
    options: ["09:25", "09:30", "09:35"],
    explanation: "Adding fifteen minutes to 09:20 gives 09:35 UTC.",
  },
  {
    title: "Tower signal",
    text: "The agreed signal is one short light followed by two long lights. Which sequence matches?",
    options: ["long, short, long", "short, long, long", "short, short, long"],
    explanation: "The short light comes first, followed by two long lights.",
  },
  {
    title: "The caretaker's keys",
    text: "The caretaker had seven keys and handed out two. How many keys remain with her?",
    options: ["5", "9", "4"],
    explanation: "Seven minus two leaves five keys.",
  },
  {
    title: "Archive pages",
    text: "A passage runs from page 12 through page 15, including both ends. How many pages is that?",
    options: ["3", "5", "4"],
    explanation: "Pages 12, 13, 14 and 15 make four pages.",
  },
  {
    title: "Bridge compass",
    text: "A compass points north. If you turn it one quarter turn to the right, where does it point?",
    options: ["West", "East", "South"],
    explanation: "A quarter turn right from north points east.",
  },
  {
    title: "Boxes at the pier",
    text: "The correct box is A, B or C. A note says it is neither A nor C. Which box remains?",
    options: ["B", "A", "C"],
    explanation: "Excluding A and C leaves box B.",
  },
  {
    title: "Bell beats",
    text: "A bell rings in groups of 2, 3, 5 and 8; each number is the sum of the previous two. What comes next?",
    options: ["10", "11", "13"],
    explanation: "The previous numbers are 5 and 8; their sum is 13.",
  },
  {
    title: "Rooftop lights",
    text: "Five lanterns were lit. Two were switched off and none were relit. How many remain lit?",
    options: ["2", "3", "7"],
    explanation: "Three of the five remain lit after two are switched off.",
  },
  {
    title: "Colored cards",
    text: "There is one red card and four blue cards. How many cards are there in total?",
    options: ["5", "4", "3"],
    explanation: "One red card plus four blue cards makes five.",
  },
  {
    title: "Flags on the bridge",
    text: "Each rope holds two flags. If four ropes are filled to capacity, how many flags are there?",
    options: ["6", "4", "8"],
    explanation: "Four ropes with two flags each hold eight flags.",
  },
  {
    title: "Midnight clock",
    text: "A clock reads 23:55 UTC. What time will it be ten minutes later?",
    options: ["00:05 the next day", "23:65 the same day", "00:15 the next day"],
    explanation:
      "Five minutes reach midnight; five more reach 00:05 the next day.",
  },
  {
    title: "Letter map",
    text: "A lock repeats the pattern A, B, C: A, B, C, A. Which letter comes next?",
    options: ["C", "B", "A"],
    explanation: "In the A, B, C cycle, B follows A.",
  },
]);
