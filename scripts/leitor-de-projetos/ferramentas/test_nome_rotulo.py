from nome_rotulo import nome_do_rotulo as n

assert n(r'\pxqc;HALL\PA:34,48m²\PPD:6,25(GESSO)') == 'HALL'
assert n(r'\P\pxqc;HALL 02\PÁ:2,58m²') == 'HALL 02'
assert n(r'ÁREA\PLIVRE\PA:19,17m²') == 'ÁREA LIVRE'
assert n(r'\PÁREA: 5,0m²') == ''
assert n(r'BANHEIRO\P3,36 m²') == 'BANHEIRO'
print('ok')
