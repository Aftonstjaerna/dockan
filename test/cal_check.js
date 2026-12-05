const ICAL = require('ical.js'); const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../src/main.js', 'utf8');
const fn = new Function('ICAL', src.slice(src.indexOf('function parseCalendar'), src.indexOf('let calSeq')) + 'return parseCalendar;')(ICAL);
const ics = ['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:a','SUMMARY:Matte 7','DTSTART:20261102T080000Z','DTEND:20261102T090000Z','RRULE:FREQ=WEEKLY;COUNT=6','EXDATE:20261109T080000Z','END:VEVENT',
'BEGIN:VEVENT','UID:a','RECURRENCE-ID:20261116T080000Z','SUMMARY:Matte 7 flyttad','DTSTART:20261117T100000Z','DTEND:20261117T110000Z','END:VEVENT',
'BEGIN:VEVENT','UID:b','SUMMARY:Lov','DTSTART;VALUE=DATE:20261221','DTEND;VALUE=DATE:20270108','END:VEVENT','END:VCALENDAR'].join('\r\n');
for (const e of fn(ics, new Date(2026, 9, 1), new Date(2027, 2, 1))) console.log(e.title, new Date(e.start).toISOString(), e.allDay);
