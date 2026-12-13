"""Refresh the reviewed geographic reference keys. Nothing is matched on spelling alone."""
import json
from urllib.request import urlopen
from pathlib import Path
from datetime import date

# Station IDs are stable in sources/records.json. Place IDs are manually reviewed.
PAIRS = {
    'station-innes':8339, 'station-prairie':8845, 'station-fort':3589,
    'aldergrove':724, 'brookswood':1141, 'fern-ridge':11945, 'glen-valley':26325,
    'milner':24210, 'walnut-grove':15931, 'bon-accord':53400, 'mineola':57600,
    'osprey-lake':47415, 'donald-station':52185, 'bramham-island':54363,
}
SHEETS={'92G/1':'9.583109','92G/2':'9.583111'}

def render(features,checked):
    rows={}
    for key,code in PAIRS.items():
        props=features[code]['properties']
        if int(props['uri'].split('/')[-1])!=code:
            raise ValueError('Wrong BC name record')
        decision=props.get('decisionDate')
        if decision: date.fromisoformat(decision)
        sheet=props['ntsMap']
        rows[key]={'record':code, 'name':props['name'], 'feature':props['featureType'],
                   'decision':decision,'status':props.get('status'), 'sheet':sheet, 'map':SHEETS.get(sheet)}
    return {'checked':checked,'places':rows}

def save(data):
    target=Path(__file__).resolve().parents[1]/'web/data/bc-places.json'
    target.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__':
    refs={}
    for code in PAIRS.values():
        with urlopen(f'https://apps.gov.bc.ca/pub/bcgnws/names/{code}.json?outputSRS=4326&outputStyle=detail',timeout=40) as f:
            refs[code]=json.load(f)['feature']
    save(render(refs,date.today().isoformat()))
