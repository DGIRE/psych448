"""Build data/atlas/graph.json for the PSYCH 448 site.

Input : ENIGMA Toolbox structural connectome (Human Connectome Project average,
        68 Desikan-Killiany cortical + 14 subcortical regions, log-scaled weights)
        and brain_graph_node_values.csv from the Lecture 11 figures (region centers).
Rule  : keep the 492 strongest links, as in Lecture 11 (12 per region on average).
Usage : python build_graph.py <hcp_connectivity folder> <brain_graph_node_values.csv> <graph.json>
"""
import sys, csv, json, itertools
import numpy as np, networkx as nx
P, CSV, OUT = sys.argv[1:4]
S = np.loadtxt(P + '/strucMatrix_with_sctx.csv', delimiter=',')
L = [x.strip() for x in open(P + '/strucLabels_with_sctx.csv').read().replace('\n', ',').split(',') if x.strip()]
n = len(L); iu = np.triu_indices(n, 1)
cut = np.sort(S[iu])[::-1][491]
A = ((S >= cut) & ~np.eye(n, dtype=bool)).astype(int)
G = nx.from_numpy_array(A)
bet, clo, clu = nx.betweenness_centrality(G), nx.closeness_centrality(G), nx.clustering(G)
eb = nx.edge_betweenness_centrality(G)
best = max(((nx.community.modularity(G, c), -s, c) for s in range(3000)
            for c in [nx.community.louvain_communities(G, seed=s)]), key=lambda t: (round(t[0], 10), t[1]))
mod = np.zeros(n, int)
def named(c):
    s = {L[i] for i in c}
    return 0 if 'L_insula' in s else 1 if 'R_superiorfrontal' in s else 2 if 'R_insula' in s else 3
for c in best[2]: mod[list(c)] = named(c)
deg = A.sum(1); part = 1 - sum((A[:, mod == k].sum(1) / deg) ** 2 for k in range(4))

NM = dict(bankssts='Banks of the superior temporal sulcus', caudalanteriorcingulate='Caudal anterior cingulate', caudalmiddlefrontal='Caudal middle frontal',
  cuneus='Cuneus', entorhinal='Entorhinal', fusiform='Fusiform', inferiorparietal='Inferior parietal', inferiortemporal='Inferior temporal', isthmuscingulate='Isthmus of the cingulate',
  lateraloccipital='Lateral occipital', lateralorbitofrontal='Lateral orbitofrontal', lingual='Lingual', medialorbitofrontal='Medial orbitofrontal', middletemporal='Middle temporal',
  parahippocampal='Parahippocampal', paracentral='Paracentral', parsopercularis='Pars opercularis', parsorbitalis='Pars orbitalis', parstriangularis='Pars triangularis',
  pericalcarine='Pericalcarine', postcentral='Postcentral', posteriorcingulate='Posterior cingulate', precentral='Precentral', precuneus='Precuneus', rostralanteriorcingulate='Rostral anterior cingulate',
  rostralmiddlefrontal='Rostral middle frontal', superiorfrontal='Superior frontal', superiorparietal='Superior parietal', superiortemporal='Superior temporal', supramarginal='Supramarginal',
  frontalpole='Frontal pole', temporalpole='Temporal pole', transversetemporal='Transverse temporal', insula='Insula', accumb='Nucleus accumbens', amyg='Amygdala', caud='Caudate',
  hippo='Hippocampus', pal='Pallidum', put='Putamen', thal='Thalamus')
LOBE = {}
for k, v in dict(F='caudalmiddlefrontal lateralorbitofrontal medialorbitofrontal paracentral parsopercularis parsorbitalis parstriangularis precentral rostralmiddlefrontal superiorfrontal frontalpole',
  C='caudalanteriorcingulate isthmuscingulate posteriorcingulate rostralanteriorcingulate insula', P='inferiorparietal postcentral precuneus superiorparietal supramarginal',
  T='bankssts entorhinal fusiform inferiortemporal middletemporal parahippocampal superiortemporal temporalpole transversetemporal', O='cuneus lateraloccipital lingual pericalcarine',
  S='accumb amyg caud hippo pal put thal').items():
    for r in v.split(): LOBE[r] = k
CONN, PROV = {'superiorfrontal', 'precuneus', 'superiorparietal'}, {'put', 'thal'}   # van den Heuvel & Sporns 2011, Fig. 6b
CLUB = CONN | PROV | {'hippo'}
xyz = {r['region']: [float(r[k]) for k in 'xyz'] for r in csv.DictReader(open(CSV))}
ref = {r['region']: r for r in csv.DictReader(open(CSV))}
nodes = []
for i, l in enumerate(L):
    b = l[2:] if l[1] == '_' else l[1:]
    assert deg[i] == int(ref[l]['degree']) and abs(bet[i] - float(ref[l]['betweenness'])) < 6e-5, l   # same graph as the slides
    nodes.append(dict(id=l[0].lower() + '-' + b, side=l[0], name=NM[b], lobe=LOBE[b], at=[round(v, 1) for v in xyz[l]], degree=int(deg[i]),
        betweenness=round(bet[i], 5), closeness=round(clo[i], 4), clustering=round(clu[i], 3), mixing=round(float(part[i]), 3), group=int(mod[i]),
        club=int(b in CLUB), hub='connector' if b in CONN else 'provincial' if b in PROV else ''))
w = lambda i, j: (S[i, j] - cut) / (S[iu].max() - cut)
edges = [[i, j, round(float(w(i, j)), 3), round(eb[(i, j)], 5)] for i, j in G.edges]

e0 = nx.global_efficiency(G)
def drop(ix):
    B = A.copy(); B[ix] = 0; B[:, ix] = 0
    return 100 * (1 - nx.global_efficiency(nx.from_numpy_array(B)) / e0)
pairs = [drop(list(t)) for t in itertools.combinations(range(n), 2)]
order = np.argsort(-deg, kind='stable'); rng = np.random.default_rng(448)
busy = [round(drop(list(order[:k])), 1) if k else 0 for k in range(21)]
rand = [round(float(np.mean([drop(list(rng.permutation(n)[:k])) for _ in range(300)])), 1) if k else 0 for k in range(21)]
json.dump(dict(source='ENIGMA Toolbox (Lariviere et al., 2021); Human Connectome Project average; 492 strongest links',
    steps=round(nx.average_shortest_path_length(G), 2), efficiency=round(e0, 4), clustering=round(nx.average_clustering(G), 3), modularity=round(best[0], 3),
    pairDrop=round(float(np.mean(pairs)), 1), attack=dict(busy=busy, random=rand), nodes=nodes, edges=edges), open(OUT, 'w', newline='\n'), separators=(',', ':'))
print('Q', best[0], 'pair mean', np.mean(pairs), 'max', max(pairs), busy, rand)
print('within-group links', sum(mod[i] == mod[j] for i, j in G.edges), 'club links', sum(nodes[i]['club'] and nodes[j]['club'] for i, j in G.edges))
