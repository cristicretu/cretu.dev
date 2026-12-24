"""Saves a year of your GitHub contributions, one number a day: python3 tools/year.py 2026"""
import json, subprocess, sys
year = sys.argv[1]
q = '{viewer{contributionsCollection(from:"%s-01-01T00:00:00Z",to:"%s-12-31T23:59:59Z"){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}' % (year, year)
weeks = json.loads(subprocess.check_output(['gh', 'api', 'graphql', '-f', 'query=' + q]))['data']['viewer']['contributionsCollection']['contributionCalendar']['weeks']
days = [d['contributionCount'] for w in weeks for d in w['contributionDays'] if d['date'].startswith(year)]
json.dump(days, open(f'src/data/year-{year}.json', 'w'), separators=(',', ':'))
print(len(days), 'days,', sum(days), 'contributions')
